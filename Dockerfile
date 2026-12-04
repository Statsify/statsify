ARG PNPM_VERSION=12.16.1
ARG NODE_VERSION=24.22.3
ARG TURBO_VERSION=2.11.13
ARG RUST_VERSION=1.99
ARG CARGO_CHEF_VERSION=0.1.78

FROM ghcr.io/pnpm/pnpm:${PNPM_VERSION} AS pnpm-bin

# install rust and cargo-chef
FROM lukemathwalker/cargo-chef:${CARGO_CHEF_VERSION}-rust-${RUST_VERSION}-slim-bookworm AS base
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

# install pnpm and node
COPY --from=pnpm-bin /opt/pnpm /opt/pnpm
RUN for bin in pnpm pn pnpx pnx; do [ -f "/opt/pnpm/$bin" ] && ln -s "/opt/pnpm/$bin" "/usr/local/bin/$bin" || true; done
RUN pnpm runtime set node "${NODE_VERSION}" -g
RUN pnpm add -g "turbo@${TURBO_VERSION}"
RUN pnpm config set store-dir /var/cache/pnpm/store && \
    pnpm config set cache-dir /var/cache/pnpm/cache

FROM base AS rust-planner
WORKDIR /app
COPY . .
RUN cargo chef prepare --recipe-path recipe.json

FROM base AS rust-cacher
WORKDIR /app
COPY --from=rust-planner /app/recipe.json recipe.json
RUN --mount=type=cache,id=cargo-registry,target=/usr/local/cargo/registry \
    --mount=type=cache,id=cargo-git,target=/usr/local/cargo/git \
    HOST_TARGET=$(rustc -vV | awk '/host:/ {print $2}') && \
    cargo chef cook --release --target "${HOST_TARGET}" --recipe-path recipe.json

FROM base AS pnpm-fetcher
WORKDIR /app
COPY pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm,target=/var/cache/pnpm \
    pnpm fetch

# export a folder with only the apps' packages and dependencies
FROM base AS pruner
WORKDIR /app
COPY . .
RUN turbo prune api discord-bot support-bot verify-server scripts --docker --out-dir /pruned

# build every app
FROM rust-cacher AS builder
WORKDIR /app
# forces pnpm-fetcher to run before builder, not needed otherwise
COPY --from=pnpm-fetcher /app/pnpm-workspace.yaml ./pnpm-workspace.yaml
COPY --from=pruner /pruned/json/ .
COPY --from=pruner /pruned/pnpm-lock.yaml ./pnpm-lock.yaml
RUN --mount=type=cache,id=pnpm,target=/var/cache/pnpm \
    pnpm install --prefer-offline --frozen-lockfile

COPY --from=pruner /pruned/full/ .
RUN --mount=type=cache,id=cargo-registry,target=/usr/local/cargo/registry \
    --mount=type=cache,id=turbo,target=/app/.turbo/cache \
    turbo run build --filter=api --filter=discord-bot --filter=support-bot

# pnpm deploy would copy the workspace packages into node_modules, where node won't strip their types
RUN --mount=type=cache,id=pnpm,target=/var/cache/pnpm \
    rm -rf node_modules apps/*/node_modules packages/*/node_modules && \
    pnpm install --prefer-offline --frozen-lockfile --prod

# blur the backgrounds without the workspace, so it only reruns when the assets change
FROM base AS backgrounds
WORKDIR /app/apps/scripts
RUN --mount=type=bind,source=apps/scripts/package.json,target=/tmp/package.json \
    --mount=type=cache,id=pnpm,target=/var/cache/pnpm \
    pnpm add "skia-canvas@$(node -p "require('/tmp/package.json').dependencies['skia-canvas']")"
COPY apps/scripts/src/blur-backgrounds.ts src/
COPY assets /app/assets
RUN node src/blur-backgrounds.ts && rm -rf /app/assets/*/backgrounds

FROM node:${NODE_VERSION}-bookworm-slim AS runtime
ENV NODE_ENV=production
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

FROM runtime AS discord-bot
COPY --from=builder /app/apps/discord-bot apps/discord-bot
WORKDIR /app/apps/discord-bot

FROM runtime AS support-bot
COPY --from=builder /app/apps/support-bot apps/support-bot
WORKDIR /app/apps/support-bot

FROM runtime AS verify-server
COPY --from=builder /app/apps/verify-server apps/verify-server
WORKDIR /app/apps/verify-server

FROM runtime AS scripts
COPY --from=builder /app/apps/scripts apps/scripts
WORKDIR /app/apps/scripts
