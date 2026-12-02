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
  printf '# live: %s\nadd_header X-Statsify-Slot %s always;\nupstream api { server 127.0.0.1:%s; }\nupstream interactions { server 127.0.0.1:%s; }\n' \
    "$slot" "$slot" "$API_PORT" "$BOT_PORT" > "$EDGE/upstreams.conf.new" \
    && mv "$EDGE/upstreams.conf.new" "$EDGE/upstreams.conf"
}

reload_edge() {
  local tag="$1"
  shared_compose "$tag" exec -T edge nginx -t -q -c /etc/nginx/statsify/nginx.conf \
    && shared_compose "$tag" exec -T edge nginx -s reload -c /etc/nginx/statsify/nginx.conf
}

# A reload only signals nginx, so this waits until the new workers answer with the slot's header
edge_answers() {
  local slot="$1" status="$2" response
  shift 2
  response="$(curl -ks -o /dev/null -D - -w 'status: %{http_code}\n' --max-time 5 "$@" | tr -d '\r')"
  grep -qix "x-statsify-slot: $slot" <<< "$response" && grep -qx "status: $status" <<< "$response"
}

# The bot answers unsigned requests with 401
probe_edge() {
  local slot="$1"
  for _ in $(seq 15); do
    if edge_answers "$slot" 200 http://127.0.0.1:3000/ \
      && edge_answers "$slot" 200 --resolve api2.statsify.net:443:127.0.0.1 https://api2.statsify.net/ \
      && edge_answers "$slot" 401 --resolve interaction.statsify.net:443:127.0.0.1 \
        https://interaction.statsify.net/; then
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

start_shared() {
  local tag="$1"
  shared_compose "$tag" up -d --wait --wait-timeout 300 --no-build --pull never "${SHARED_SERVICES[@]}" \
    && shared_stable "$tag"
}

# Called where errexit is off (left of ||), so every step checks its own result.
# Returns 2 when the edge may still send traffic to $slot, so it has to keep running.
switch_to() {
  local slot="$1" tag="$2" previous="$3" previous_tag
  previous_tag="$(slot_tag "$previous")"

  log "Switching the edge to $slot"
  rm -rf "$EDGE/previous" && mkdir "$EDGE/previous" || return 1
  if [ -f "$EDGE/upstreams.conf" ]; then
    cp "$EDGE/nginx.conf" "$EDGE/upstreams.conf" "$EDGE/previous/" || return 1
  fi

  if ! cp deploy/edge/nginx.conf "$EDGE/nginx.conf" \
    || ! write_upstreams "$slot" \
    || ! shared_compose "$tag" up -d --wait edge \
    || ! reload_edge "$tag" \
    || ! probe_edge "$slot"; then
    log "The edge didn't reach $slot, switching back"
    restore_edge "$tag" "$previous" || return 2
    return 1
  fi

  log "Replacing ${SHARED_SERVICES[*]} with $tag"
  if ! start_shared "$tag"; then
    log "$tag failed to start ${SHARED_SERVICES[*]}, putting $previous back"
    if [ -n "$previous_tag" ]; then
      start_shared "$previous_tag" || log "WARNING: ${SHARED_SERVICES[*]} didn't come back on $previous_tag"
    else
      shared_compose "$tag" stop "${SHARED_SERVICES[@]}" || true
    fi
    restore_edge "$tag" "$previous" || return 2
    return 1
  fi
}

# On a first deploy there's nothing to go back to, so no slot stays recorded as live
restore_edge() {
  local tag="$1" previous="$2"
  if [ ! -f "$EDGE/previous/upstreams.conf" ]; then
    rm -f "$EDGE/upstreams.conf"
    return 0
  fi
  cp "$EDGE/previous/nginx.conf" "$EDGE/previous/upstreams.conf" "$EDGE/" \
    && reload_edge "$tag" \
    && probe_edge "$previous" \
    || { log "WARNING: the edge didn't come back to $previous, check it now"; return 1; }
  log "Draining the requests sent to $tag"
  drain_edge "$tag"
}

# Old nginx workers exit once their requests finish, so a slot stops only after that
drain_edge() {
  local tag="$1"
  for _ in $(seq 150); do
    shared_compose "$tag" exec -T edge pgrep -f 'shutting down' > /dev/null || break
    sleep 2
  done
  # Deferred Discord replies keep running after their request has closed
  sleep 30
}

drain_and_stop() {
  local slot="$1" tag
  tag="$(slot_tag "$slot")"
  [ -n "$tag" ] || return 0

  log "Draining $slot"
  drain_edge "$tag"
  log "Stopping $slot, kept for a rollback"
  slot_compose "$slot" "$tag" stop
}

# Fresh containers, so the bot posts its own commands again even on a rollback
start_slot() {
  local slot="$1" tag="$2"
  log "Starting $tag in $slot"
  slot_compose "$slot" "$tag" up -d --wait --wait-timeout 300 --remove-orphans \
    --force-recreate --no-build --pull never \
    || { log "$tag isn't healthy in $slot, leaving the live slot as it is"; return 1; }
}

# The slot's bot posted its commands as it started, so the live release's bot posts its own again
abandon_slot() {
  local slot="$1" tag="$2" live_tag
  live_tag="$(slot_tag "$(other_slot "$slot")")"
  slot_compose "$slot" "$tag" stop || true
  [ -n "$live_tag" ] || return 0

  log "Posting the commands of $live_tag again"
  slot_compose "$slot" "$live_tag" up -d --wait --wait-timeout 300 --force-recreate \
    --no-build --pull never discord-bot \
    || log "WARNING: $live_tag didn't post its commands again, deploy or roll back to fix them"
  slot_compose "$slot" "$live_tag" stop || true
}

# Keeps both slots' releases, which covers the singletons a rollback puts back
prune_images() {
  local keep=" $(slot_tag blue) $(slot_tag green) " image
  docker images --filter "label=org.opencontainers.image.source=https://github.com/Statsify/statsify" \
    --format '{{.Repository}}:{{.Tag}}' | while read -r image; do
    [[ "$keep" == *" ${image##*:} "* ]] || docker rmi "$image" > /dev/null || true
  done
  docker image prune -f > /dev/null
  docker builder prune -f --filter until=168h > /dev/null
}

# An interrupted run can leave the file ahead of nginx, so nginx catches up first
reconcile_edge() {
  if [ -f "$EDGE/upstreams.conf" ] && [ -n "$(shared_compose unused ps -q edge)" ]; then
    reload_edge unused
  fi
}

deploy() {
  local tag="$1" live idle
  reconcile_edge
  live="$(live_slot)"
  idle="$(other_slot "${live:-green}")"

  # Deploying it again would put the same release in both slots and prune the rollback target
  if [ -n "$live" ] && [ "$(slot_tag "$live")" = "$tag" ]; then
    log "$tag is already live in $live"
    return 0
  fi

  log "Building $tag"
  TAG="$tag" API_PORT=unused BOT_PORT=unused \
    docker compose -f compose.prod.yml --profile slot --profile shared build --pull

  start_slot "$idle" "$tag" || { abandon_slot "$idle" "$tag"; exit 1; }
  switch_to "$idle" "$tag" "$live" || {
    [ $? -eq 2 ] || abandon_slot "$idle" "$tag"
    exit 1
  }
  # Recorded only after the switch, so a rollback never picks a release that failed
  echo "$tag" > "$STATE/$idle.tag"
  # The release is live from here, so cleanup only warns
  if [ -n "$live" ]; then drain_and_stop "$live" || log "WARNING: $live didn't stop"; fi

  prune_images || log "WARNING: pruning old images failed"
  log "Deployed $tag to $idle"
}

rollback() {
  local live previous tag
  reconcile_edge
  live="$(live_slot)"
  [ -n "$live" ] || { echo "Nothing is deployed" >&2; exit 1; }
  previous="$(other_slot "$live")"
  tag="$(slot_tag "$previous")"
  [ -n "$tag" ] || { echo "$previous has never run, so there's nothing to roll back to" >&2; exit 1; }

  start_slot "$previous" "$tag" || { abandon_slot "$previous" "$tag"; exit 1; }
  switch_to "$previous" "$tag" "$live" || {
    [ $? -eq 2 ] || abandon_slot "$previous" "$tag"
    exit 1
  }
  drain_and_stop "$live" || log "WARNING: $live didn't stop"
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
