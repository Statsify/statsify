#!/usr/bin/env bash
#
# Copyright (c) Statsify
#
# This source code is licensed under the GNU GPL v3 license found in the
# LICENSE file in the root directory of this source tree.
# https://github.com/Statsify/statsify/blob/main/LICENSE
#
# Blue-green deploys on the box. The API and the Discord bot run in two slots
# (compose projects statsify-blue and statsify-green) and the edge nginx sends
# traffic to the live one. The rest run once, in the statsify project.
#
#   deploy/deploy.sh deploy <tag>   build <tag>, start it in the idle slot and switch to it
#   deploy/deploy.sh rollback       switch back to the previous slot, which is kept stopped
#   deploy/deploy.sh status         show the live slot and what each slot runs

set -euo pipefail

cd "$(dirname "$0")/.."

STATE=/var/lib/statsify
EDGE="$STATE/edge"
SHARED_SERVICES=(support-bot verify-server leaderboard-limiting)

log() { echo "==> $*"; }

other_slot() { [ "$1" = blue ] && echo green || echo blue; }

# The upstreams file is the record of which slot is live, so nginx and this script can't disagree
live_slot() { sed -n 's/^# live: //p' "$EDGE/upstreams.conf" 2>/dev/null || true; }

slot_tag() { cat "$STATE/$1.tag" 2>/dev/null || true; }

slot_ports() {
  case "$1" in
    blue) export API_PORT=3001 BOT_PORT=4001 ;;
    green) export API_PORT=3002 BOT_PORT=4002 ;;
  esac
}

slot_compose() {
  local slot="$1" tag="$2"
  shift 2
  slot_ports "$slot"
  TAG="$tag" docker compose -f compose.prod.yml -p "statsify-$slot" --profile slot "$@"
}

# Compose reads the whole file, so the slot ports need a value even where they're unused
shared_compose() {
  local tag="$1"
  shift
  TAG="$tag" API_PORT=unused BOT_PORT=unused \
    docker compose -f compose.prod.yml -p statsify --profile shared "$@"
}

write_upstreams() {
  local slot="$1"
  slot_ports "$slot"
  printf '# live: %s\nupstream api { server 127.0.0.1:%s; }\nupstream interactions { server 127.0.0.1:%s; }\n' \
    "$slot" "$API_PORT" "$BOT_PORT" > "$EDGE/upstreams.conf.new"
  mv "$EDGE/upstreams.conf.new" "$EDGE/upstreams.conf"
}

reload_edge() {
  local tag="$1"
  shared_compose "$tag" exec -T edge nginx -t -q -c /etc/nginx/statsify/nginx.conf
  shared_compose "$tag" exec -T edge nginx -s reload -c /etc/nginx/statsify/nginx.conf
}

# Both routes answer through the edge; the bot answers unsigned requests with 401
probe_edge() {
  for _ in $(seq 15); do
    if curl -fsS -o /dev/null --max-time 5 http://127.0.0.1:3000/ \
      && [ "$(curl -ks -o /dev/null -w '%{http_code}' --max-time 5 \
        --resolve interaction.statsify.net:443:127.0.0.1 https://interaction.statsify.net/)" = 401 ]; then
      return 0
    fi
    sleep 2
  done
  return 1
}

# Without healthchecks, a failed start shows up as an exit or a restart soon after
shared_stable() {
  local tag="$1" id
  sleep 30
  for service in "${SHARED_SERVICES[@]}"; do
    id="$(shared_compose "$tag" ps -q "$service")"
    [ -n "$id" ] || return 1
    [ "$(docker inspect -f '{{.State.Running}} {{.RestartCount}}' "$id")" = "true 0" ] || return 1
  done
}

switch_to() {
  local slot="$1" tag="$2" previous="$3"
  local previous_tag
  previous_tag="$(slot_tag "$previous")"

  log "Switching the edge to $slot"
  cp deploy/edge/nginx.conf "$EDGE/nginx.conf"
  [ -f "$EDGE/upstreams.conf" ] && cp "$EDGE/upstreams.conf" "$EDGE/upstreams.conf.previous"
  write_upstreams "$slot"

  if [ -z "$(shared_compose "$tag" ps -q edge)" ]; then
    shared_compose "$tag" up -d --wait edge
  fi

  if ! reload_edge "$tag" || ! probe_edge; then
    log "The edge didn't reach $slot, switching back"
    restore_edge "$tag" "$previous_tag"
    return 1
  fi

  log "Replacing ${SHARED_SERVICES[*]} with $tag"
  if ! shared_compose "$tag" up -d --wait --wait-timeout 300 "${SHARED_SERVICES[@]}" \
    || ! shared_stable "$tag"; then
    log "$tag failed to start ${SHARED_SERVICES[*]}, rolling them back"
    if [ -n "$previous_tag" ]; then
      shared_compose "$previous_tag" up -d --wait --wait-timeout 300 "${SHARED_SERVICES[@]}" || true
    fi
    restore_edge "$tag" "$previous_tag"
    return 1
  fi
}

restore_edge() {
  local tag="$1" previous_tag="$2"
  if [ -f "$EDGE/upstreams.conf.previous" ]; then
    mv "$EDGE/upstreams.conf.previous" "$EDGE/upstreams.conf"
    reload_edge "${previous_tag:-$tag}" || true
  fi
}

# Old nginx workers exit once their requests finish, so the old slot stops only after that
drain_and_stop() {
  local slot="$1" tag
  tag="$(slot_tag "$slot")"
  [ -n "$tag" ] || return 0

  log "Draining $slot"
  for _ in $(seq 150); do
    shared_compose "$tag" exec -T edge pgrep -f 'shutting down' > /dev/null || break
    sleep 2
  done
  # Deferred Discord replies keep running after their request has closed
  sleep 30

  log "Stopping $slot, kept for a rollback"
  slot_compose "$slot" "$tag" stop
}

start_slot() {
  local slot="$1" tag="$2"
  log "Starting $tag in $slot"
  if ! slot_compose "$slot" "$tag" up -d --wait --wait-timeout 300 --remove-orphans; then
    log "$tag isn't healthy in $slot, leaving the live slot as it is"
    slot_compose "$slot" "$tag" stop || true
    return 1
  fi
}

deploy() {
  local tag="$1" live idle
  live="$(live_slot)"
  idle="$(other_slot "${live:-green}")"

  log "Building $tag"
  TAG="$tag" API_PORT=unused BOT_PORT=unused \
    docker compose -f compose.prod.yml --profile slot --profile shared build --pull

  start_slot "$idle" "$tag"
  switch_to "$idle" "$tag" "$live" || {
    slot_compose "$idle" "$tag" stop || true
    exit 1
  }
  # Recorded only after the switch, so a rollback never picks a release that failed
  echo "$tag" > "$STATE/$idle.tag"
  [ -n "$live" ] && drain_and_stop "$live"

  # Images used by a container, stopped ones included, are kept
  docker image prune -af --filter "label=org.opencontainers.image.source=https://github.com/Statsify/statsify" \
    --filter "until=336h"
  log "Deployed $tag to $idle"
}

rollback() {
  local live previous tag
  live="$(live_slot)"
  [ -n "$live" ] || { echo "Nothing is deployed" >&2; exit 1; }
  previous="$(other_slot "$live")"
  tag="$(slot_tag "$previous")"
  [ -n "$tag" ] || { echo "$previous has never run, so there's nothing to roll back to" >&2; exit 1; }

  start_slot "$previous" "$tag"
  switch_to "$previous" "$tag" "$live" || {
    slot_compose "$previous" "$tag" stop || true
    exit 1
  }
  drain_and_stop "$live"
  log "Rolled back to $tag in $previous"
}

status() {
  local live
  live="$(live_slot)"
  echo "live: ${live:-none}"
  for slot in blue green; do echo "$slot: $(slot_tag "$slot")"; done
  docker ps -a --filter label=com.docker.compose.project --format '{{.Names}}\t{{.Image}}\t{{.Status}}' \
    | grep '^statsify' || true
}

mkdir -p "$EDGE"
exec 9> "$STATE/deploy.lock"
flock 9

case "${1:-}" in
  deploy) deploy "${2:?usage: deploy.sh deploy <tag>}" ;;
  rollback) rollback ;;
  status) status ;;
  *) echo "usage: deploy.sh deploy <tag> | rollback | status" >&2; exit 1 ;;
esac
