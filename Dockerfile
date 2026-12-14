# renovate: datasource=docker depName=ghcr.io/pnpm/pnpm
ARG PNPM_VERSION=12.26.0
# renovate: datasource=docker depName=node
ARG NODE_VERSION=26.15.0
# renovate: datasource=npm depName=turbo
ARG TURBO_VERSION=2.11.14
# renovate: datasource=docker depName=rust
ARG RUST_VERSION=1.99
# renovate: datasource=github-release-attachments depName=aptible/supercronic
ARG SUPERCRONIC_AMD64_TAG=v0.2.52
ARG SUPERCRONIC_AMD64_SHA256=e618162b8c48b42027460defcfebf68349011c99c65e263a9965623a035be48f
# renovate: datasource=github-release-attachments depName=aptible/supercronic
ARG SUPERCRONIC_ARM64_TAG=v0.2.52
ARG SUPERCRONIC_ARM64_SHA256=24b5a952bd025cb4d49f900b9c68e3d7c525e155296b08457cb9bc6514be2a1d

FROM ghcr.io/pnpm/pnpm:${PNPM_VERSION} AS pnpm-bin

# install rust
FROM rust:${RUST_VERSION}-slim-bookworm AS base
ARG NODE_VERSION
ARG TURBO_VERSION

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
RUN pnpm runtime set node "${NODE_VERSION}" -g
RUN pnpm add -g "turbo@${TURBO_VERSION}"
RUN pnpm config set store-dir /var/cache/pnpm/store && \
    pnpm config set cache-dir /var/cache/pnpm/cache

FROM base AS pnpm-fetcher
WORKDIR /app
COPY pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm,target=/var/cache/pnpm \
    pnpm fetch

FROM base AS pruner
RUN --mount=type=bind,target=/src,rw \
    cd /src && \
    turbo prune api discord-bot support-bot verify-server --docker --out-dir /pruned && \
    for manifest in packages/*/Cargo.toml; do cp -r --parents "$manifest" "${manifest%Cargo.toml}src" /pruned/full; done

FROM base AS deps
WORKDIR /app
# forces pnpm-fetcher to run before deps, not needed otherwise
COPY --from=pnpm-fetcher /app/pnpm-workspace.yaml ./pnpm-workspace.yaml
COPY --from=pruner /pruned/json/ .
COPY --from=pruner /pruned/pnpm-lock.yaml ./pnpm-lock.yaml
RUN --mount=type=cache,id=pnpm,target=/var/cache/pnpm \
    pnpm install --prefer-offline --frozen-lockfile

# build every app
FROM deps AS builder
COPY --from=pruner /pruned/full/ .
RUN --mount=type=cache,id=cargo-registry,target=/usr/local/cargo/registry \
    --mount=type=cache,id=cargo-git,target=/usr/local/cargo/git \
    --mount=type=cache,id=cargo-target,target=/app/target \
    --mount=type=cache,id=turbo,target=/app/.turbo/cache \
    turbo run build --filter=api --filter=discord-bot --filter=support-bot --filter=verify-server

# pnpm stamps these files with the time
RUN --mount=type=cache,id=pnpm,target=/var/cache/pnpm \
    pnpm prune --prod && \
    rm node_modules/.modules.yaml node_modules/.pnpm-workspace-state-v1.json

FROM deps AS backgrounds
COPY --from=pruner /pruned/full/packages/assets packages/assets
COPY assets assets
RUN pnpm --filter @statsify/assets blur-backgrounds && rm -rf assets/*/backgrounds

FROM deps AS packs
COPY --from=pruner /pruned/full/packages/assets packages/assets
RUN pnpm --filter @statsify/assets packs

# build the bots' Minecraft fonts
FROM rust:${RUST_VERSION}-slim-bookworm AS fonts
RUN apt-get update && apt-get install -y --no-install-recommends g++ && \
    rm -rf /var/lib/apt/lists/*
WORKDIR /app/packages/minecraft-font
COPY packages/minecraft-font .
COPY packages/rendering/positions.json ../rendering/
RUN --mount=type=bind,source=assets,target=/app/assets \
    --mount=type=cache,id=cargo-registry,target=/usr/local/cargo/registry \
    --mount=type=cache,id=cargo-git,target=/usr/local/cargo/git \
    --mount=type=cache,id=minecraft-font-target,target=/app/packages/minecraft-font/target \
    sh generate-bot.sh

FROM scratch AS supercronic-amd64
ARG SUPERCRONIC_AMD64_TAG
ARG SUPERCRONIC_AMD64_SHA256
ADD --checksum=sha256:${SUPERCRONIC_AMD64_SHA256} --chmod=755 \
    https://github.com/aptible/supercronic/releases/download/${SUPERCRONIC_AMD64_TAG}/supercronic-linux-amd64 /supercronic

FROM scratch AS supercronic-arm64
ARG SUPERCRONIC_ARM64_TAG
ARG SUPERCRONIC_ARM64_SHA256
ADD --checksum=sha256:${SUPERCRONIC_ARM64_SHA256} --chmod=755 \
    https://github.com/aptible/supercronic/releases/download/${SUPERCRONIC_ARM64_TAG}/supercronic-linux-arm64 /supercronic

FROM supercronic-${TARGETARCH} AS supercronic

FROM node:${NODE_VERSION}-bookworm-slim AS runtime
ENV NODE_ENV=production
ENV FORCE_COLOR=3
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    fontconfig \
    libvulkan1 \
    mesa-vulkan-drivers \
    && rm -rf /var/lib/apt/lists/* && \
    groupadd --system --gid 10001 statsify && \
    useradd --system --uid 10001 --gid statsify --no-create-home statsify
WORKDIR /app
COPY --from=backgrounds /app/assets assets
COPY --from=packs /app/assets/public/resource-packs assets/public/resource-packs
COPY locales locales
COPY --from=builder /app/node_modules node_modules
COPY --from=builder /app/packages packages

FROM runtime AS api
RUN mkdir -p /media && chown statsify:statsify /media
COPY --from=builder /app/apps/api apps/api
WORKDIR /app/apps/api
USER statsify
CMD ["node", "--run", "start"]

FROM runtime AS discord-bot
COPY --from=builder /app/apps/discord-bot apps/discord-bot
COPY --from=fonts /app/packages/rendering/fonts packages/rendering/fonts
WORKDIR /app/apps/discord-bot
RUN chown statsify:statsify .
USER statsify
CMD ["node", "--run", "start"]

FROM runtime AS support-bot
COPY --from=builder /app/apps/support-bot apps/support-bot
COPY --from=fonts /app/packages/rendering/fonts/default packages/rendering/fonts/default
WORKDIR /app/apps/support-bot
RUN chown statsify:statsify .
USER statsify
CMD ["node", "--run", "start"]

FROM runtime AS verify-server
COPY --from=builder /app/apps/verify-server apps/verify-server
WORKDIR /app/apps/verify-server
USER statsify
CMD ["node", "--run", "start"]

FROM api AS leaderboard-limiting
COPY --from=supercronic /supercronic /usr/local/bin/supercronic
COPY <<EOF crontab
*/10 * * * * node src/leaderboards/limit-redis.ts
EOF
