ARG PNPM_VERSION=12.16.1
ARG NODE_VERSION=24.22.3
# renovate: datasource=npm depName=turbo
ARG TURBO_VERSION=2.11.13
# renovate: datasource=npm depName=skia-canvas
ARG SKIA_CANVAS_VERSION=4.0.0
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

RUN --mount=type=cache,id=pnpm,target=/var/cache/pnpm \
    pnpm prune --prod

# blur the backgrounds without the workspace, so it only reruns when the assets or skia-canvas change
FROM base AS backgrounds
WORKDIR /app/apps/scripts
ARG SKIA_CANVAS_VERSION
RUN --mount=type=cache,id=pnpm,target=/var/cache/pnpm \
    pnpm add "skia-canvas@${SKIA_CANVAS_VERSION}"
COPY apps/scripts/src/blur-backgrounds.ts src/
COPY assets /app/assets
RUN node src/blur-backgrounds.ts && rm -rf /app/assets/*/backgrounds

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
