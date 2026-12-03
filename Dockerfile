# syntax=docker/dockerfile:1.29@sha256:572cebbc2b15e6f84c077742952674889cb63cd5e9b80abdffcbe587b6f19183

FROM ghcr.io/pnpm/pnpm:12.16.1@sha256:33081d3d2c96ba582d316cfd630f0f43961d9c60ff919b50edd1835a1462976b AS pnpm

FROM debian:trixie-slim@sha256:8aa5a7bf5a1955bddbe7d74fcdd0b91ab30e74362a8b73af672b0481b35b44a0 AS os
# Node 26's binary links libatomic, which slim images leave out
RUN apt-get update \
  && apt-get install -y --no-install-recommends libatomic1 \
  && rm -rf /var/lib/apt/lists/*

# Node and turbo come from the lockfile, so they match local and CI builds.
# Only their versions go on, so other lockfile changes keep the layers below cached.
FROM os AS versions
RUN --mount=type=bind,source=pnpm-lock.yaml,target=/tmp/pnpm-lock.yaml \
  grep -m1 -o 'node@runtime:[0-9.]*' /tmp/pnpm-lock.yaml | cut -d: -f2 > /node-version \
  && grep -m1 -o '^  turbo@[0-9.]*' /tmp/pnpm-lock.yaml | tr -d ' ' > /turbo

FROM os AS node
ENV PNPM_HOME=/pnpm CI=true TURBO_TELEMETRY_DISABLED=1
ENV PATH="$PNPM_HOME/bin:$PNPM_HOME:$PATH"
COPY --from=pnpm /opt/pnpm /opt/pnpm
RUN ln -s /opt/pnpm/pnpm /usr/local/bin/pnpm \
  && pnpm config set store-dir /var/cache/pnpm/store -g
COPY --from=versions /node-version /turbo /tmp/
# Not on the store cache: pnpm links global packages from the store.
# /pnpm/bin/node is pnpm's shim, so the runtime copies the binary it points to.
RUN pnpm runtime set node "$(cat /tmp/node-version)" -g \
  && pnpm add -g "$(cat /tmp/turbo)" \
  && cp "$(node -p process.execPath)" /usr/local/bin/node

FROM node AS prune
RUN --mount=type=bind,target=/src,rw \
  cd /src \
  && for app in api discord-bot support-bot verify-server scripts; do \
    turbo prune "$app" --docker --out-dir "/prune/$app"; \
  done

FROM rust:1-slim-trixie@sha256:391b75c3f92c9be38199a8c5b93a4e05394f1b33e288aac99f327706f918a578 AS skin-renderer
WORKDIR /app
COPY rust-toolchain.toml ./
RUN rustup toolchain install
COPY Cargo.toml Cargo.lock ./
COPY packages/skin-renderer/Cargo.toml packages/skin-renderer/build.rs packages/skin-renderer/
COPY packages/skin-renderer/src packages/skin-renderer/src
# The same build as napi's, named the way index.cjs loads it
RUN --mount=type=cache,id=cargo-registry,target=/usr/local/cargo/registry \
  --mount=type=cache,id=skin-renderer-target,target=/app/target \
  cargo build --release --locked \
  && case "$(uname -m)" in x86_64) arch=x64 ;; aarch64) arch=arm64 ;; esac \
  && mkdir /out \
  && cp target/release/libstatsify_skin_renderer.so "/out/skin-renderer.linux-$arch-gnu.node"

FROM node AS build
ARG APP
WORKDIR /app
COPY --from=prune /prune/${APP}/json/ /prune/${APP}/pnpm-lock.yaml ./
RUN --mount=type=cache,id=pnpm,target=/var/cache/pnpm pnpm install --frozen-lockfile --prefer-offline
COPY --from=prune /prune/${APP}/full/ .
# The skin renderer has its own stage, so a change to the apps doesn't recompile it
RUN pnpm --filter "${APP}..." --filter "!@statsify/skin-renderer" run build

FROM build AS deploy
RUN --mount=type=cache,id=pnpm,target=/var/cache/pnpm \
  pnpm deploy --filter "${APP}" --prod --prefer-offline /prod

FROM build AS api-deploy
COPY --from=skin-renderer /out/ packages/skin-renderer/
RUN --mount=type=cache,id=pnpm,target=/var/cache/pnpm \
  pnpm deploy --filter "${APP}" --prod --prefer-offline /prod

# Only reruns when the backgrounds change, not on every commit
FROM node AS backgrounds
WORKDIR /app/apps/scripts
RUN --mount=type=bind,source=apps/scripts/package.json,target=/tmp/package.json \
  --mount=type=cache,id=pnpm,target=/var/cache/pnpm \
  pnpm add "skia-canvas@$(sed -n 's/.*"skia-canvas": "\(.*\)".*/\1/p' /tmp/package.json)"
COPY apps/scripts/src/blur-backgrounds.ts src/
COPY --parents assets/*/backgrounds assets/*/LICENSE /app/
RUN node src/blur-backgrounds.ts && rm -rf /app/assets/*/backgrounds

FROM os AS runtime
LABEL org.opencontainers.image.source=https://github.com/Statsify/statsify
ENV NODE_ENV=production
RUN groupadd --system --gid 10001 statsify \
  && useradd --system --uid 10001 --gid statsify --no-create-home statsify
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --exclude=*/backgrounds assets /app/assets
COPY --from=backgrounds /app/assets /app/assets

FROM runtime AS app
COPY locales /app/locales
ARG APP
# Owned by the app user, since the bots write commands.json next to their code
WORKDIR /app/apps/${APP}
COPY --from=deploy /prod .
RUN chown statsify:statsify .
# Last, so a new release only rebuilds this layer
ARG RELEASE COMMIT_SHA
ENV RELEASE=${RELEASE} COMMIT_SHA=${COMMIT_SHA} SENTRY_RELEASE=${RELEASE:-${COMMIT_SHA}}
USER statsify
CMD ["node", "--enable-source-maps", "."]

FROM runtime AS api
# Skins render on lavapipe, Mesa's software Vulkan driver
RUN apt-get update \
  && apt-get install -y --no-install-recommends fontconfig libvulkan1 mesa-vulkan-drivers \
  && rm -rf /var/lib/apt/lists/*
COPY locales /app/locales
WORKDIR /app/apps/api
COPY --from=api-deploy /prod .
ARG RELEASE COMMIT_SHA
ENV RELEASE=${RELEASE} COMMIT_SHA=${COMMIT_SHA} SENTRY_RELEASE=${RELEASE:-${COMMIT_SHA}}
USER statsify
CMD ["node", "--enable-source-maps", "."]
