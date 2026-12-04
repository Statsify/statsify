ARG PNPM_VERSION=12.16.1
ARG NODE_VERSION=24.22.3
ARG RUST_VERSION=1.99
ARG SUPERCRONIC_VERSION=0.2.52

FROM ghcr.io/pnpm/pnpm:${PNPM_VERSION} AS pnpm-bin

FROM mikefarah/yq:4.54.3@sha256:7834187596ad56fd5a81436114e0b0b9dd54c91bb43946d1f7145b2be5f9c3d2 AS yq

# read node, turbo and skia-canvas versions from the lockfile
FROM node:${NODE_VERSION}-bookworm-slim AS versions
ARG NODE_VERSION
COPY --from=yq /usr/bin/yq /usr/local/bin/yq
RUN --mount=type=bind,source=pnpm-lock.yaml,target=/tmp/pnpm-lock.yaml \
    mkdir /versions && \
    yq -e 'select(.importers["."].devDependencies) | .importers["."].devDependencies.node.version | sub("^runtime:"; "")' \
      /tmp/pnpm-lock.yaml > /versions/node && \
    yq -e 'select(.importers["."].devDependencies) | .importers["."].devDependencies.turbo.version' \
      /tmp/pnpm-lock.yaml > /versions/turbo && \
    yq -e 'select(.importers["apps/scripts"]) | .importers["apps/scripts"].dependencies.skia-canvas.version | sub("[(].*$"; "")' \
      /tmp/pnpm-lock.yaml > /versions/skia-canvas && \
    if [ "$(cat /versions/node)" != "${NODE_VERSION}" ]; then \
      echo "NODE_VERSION ${NODE_VERSION} doesn't match the lockfile's node $(cat /versions/node)" && exit 1; \
    fi

# install rust
FROM rust:${RUST_VERSION}-slim-bookworm AS base

# set rust env
ENV RUSTUP_HOME="/usr/local/rustup"
ENV CARGO_HOME="/usr/local/cargo"
ENV CARGO_TARGET_DIR="/app/target"

# set pnpm env
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME/bin:$PNPM_HOME:$PATH"
ENV TURBO_TELEMETRY_DISABLED=1

# install pnpm, node and turbo
COPY --from=pnpm-bin /opt/pnpm /opt/pnpm
RUN for bin in pnpm pn pnpx pnx; do [ -f "/opt/pnpm/$bin" ] && ln -s "/opt/pnpm/$bin" "/usr/local/bin/$bin" || true; done
COPY --from=versions /versions/node /versions/turbo /tmp/
RUN pnpm runtime set node "$(cat /tmp/node)" -g
RUN pnpm add -g "turbo@$(cat /tmp/turbo)"
RUN pnpm config set store-dir /var/cache/pnpm/store && \
    pnpm config set cache-dir /var/cache/pnpm/cache

FROM base AS pnpm-fetcher
WORKDIR /app
COPY pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm,target=/var/cache/pnpm \
    pnpm fetch

# export a folder with only the apps' packages and dependencies
FROM base AS pruner
RUN --mount=type=bind,target=/src,rw \
    cd /src && \
    turbo prune api discord-bot support-bot verify-server scripts --docker --out-dir /pruned

# build every app
FROM base AS builder
WORKDIR /app
# forces pnpm-fetcher to run before builder, not needed otherwise
COPY --from=pnpm-fetcher /app/pnpm-workspace.yaml ./pnpm-workspace.yaml
COPY --from=pruner /pruned/json/ .
COPY --from=pruner /pruned/pnpm-lock.yaml ./pnpm-lock.yaml
RUN --mount=type=cache,id=pnpm,target=/var/cache/pnpm \
    pnpm install --prefer-offline --frozen-lockfile

COPY --from=pruner /pruned/full/ .
RUN --mount=type=cache,id=cargo-registry,target=/usr/local/cargo/registry \
    --mount=type=cache,id=cargo-git,target=/usr/local/cargo/git \
    --mount=type=cache,id=cargo-target,target=/app/target \
    --mount=type=cache,id=turbo,target=/app/.turbo/cache \
    turbo run build --filter=api --filter=discord-bot --filter=support-bot

# pnpm deploy would copy the workspace packages into node_modules, where node won't strip their types
RUN --mount=type=cache,id=pnpm,target=/var/cache/pnpm \
    rm -rf node_modules apps/*/node_modules packages/*/node_modules && \
    pnpm install --prefer-offline --frozen-lockfile --prod

# blur the backgrounds without the workspace, so it only reruns when the assets or skia-canvas change
FROM base AS backgrounds
WORKDIR /app/apps/scripts
COPY --from=versions /versions/skia-canvas /tmp/
RUN --mount=type=cache,id=pnpm,target=/var/cache/pnpm \
    pnpm add "skia-canvas@$(cat /tmp/skia-canvas)"
COPY apps/scripts/src/blur-backgrounds.ts src/
COPY assets /app/assets
RUN node src/blur-backgrounds.ts && rm -rf /app/assets/*/backgrounds

FROM debian:bookworm-slim AS supercronic
ARG SUPERCRONIC_VERSION
ARG TARGETARCH
ADD --chmod=755 https://github.com/aptible/supercronic/releases/download/v${SUPERCRONIC_VERSION}/supercronic-linux-${TARGETARCH} /supercronic
RUN case "$TARGETARCH" in \
      amd64) sum=e618162b8c48b42027460defcfebf68349011c99c65e263a9965623a035be48f ;; \
      arm64) sum=24b5a952bd025cb4d49f900b9c68e3d7c525e155296b08457cb9bc6514be2a1d ;; \
    esac && \
    echo "$sum  /supercronic" | sha256sum -c -

FROM node:${NODE_VERSION}-bookworm-slim AS runtime
ENV NODE_ENV=production
ENV FORCE_COLOR=3
ENV NODE_OPTIONS=--unhandled-rejections=warn
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    && rm -rf /var/lib/apt/lists/* && \
    groupadd --system --gid 10001 statsify && \
    useradd --system --uid 10001 --gid statsify --no-create-home statsify
WORKDIR /app
COPY --from=backgrounds /app/assets assets
COPY locales locales
COPY --from=builder /app/node_modules node_modules
COPY --from=builder /app/packages packages
CMD ["node", "--enable-source-maps", "."]

FROM runtime AS api
RUN apt-get update && apt-get install -y --no-install-recommends \
    fontconfig \
    libvulkan1 \
    mesa-vulkan-drivers \
    && rm -rf /var/lib/apt/lists/*
COPY --from=builder /app/apps/api apps/api
WORKDIR /app/apps/api
USER statsify

FROM runtime AS discord-bot
COPY --from=builder /app/apps/discord-bot apps/discord-bot
WORKDIR /app/apps/discord-bot
# the bots write commands.json next to their code
RUN chown statsify:statsify .
USER statsify

FROM runtime AS support-bot
COPY --from=builder /app/apps/support-bot apps/support-bot
WORKDIR /app/apps/support-bot
RUN chown statsify:statsify .
USER statsify

FROM runtime AS verify-server
COPY --from=builder /app/apps/verify-server apps/verify-server
WORKDIR /app/apps/verify-server
USER statsify

FROM runtime AS scripts
COPY --from=supercronic /supercronic /usr/local/bin/supercronic
COPY --from=builder /app/apps/scripts apps/scripts
WORKDIR /app/apps/scripts
COPY <<EOF crontab
*/10 * * * * node --enable-source-maps src/limit-redis.ts
EOF
USER statsify
