# syntax=docker/dockerfile:1
# The tolva daemon: site/src/content/docs/guides/container.md. TOOLS selects optional analysis tools
# from deploy/container/tools.txt ("all", or names separated by spaces); the default image has none.

FROM --platform=$BUILDPLATFORM node:26.13.1-trixie-slim@sha256:abe7e5a82b61a8ef67b315b85497c9e65173387ccf2f4a029248184b8e020be5 AS build
ARG PNPM_VERSION=12.18.0
WORKDIR /src
RUN npm install --global --no-audit --no-fund "pnpm@${PNPM_VERSION}"
COPY . .
RUN pnpm install --frozen-lockfile --filter "@tolva/cli..." \
 && pnpm --filter @tolva/cli build

# tolva-metrics, built from crates/ on the build platform and cross-compiled for the target.
FROM --platform=$BUILDPLATFORM rust:1.100.0-slim-trixie@sha256:24516ae4487ab804e3db145c93f7240e58e225587ab9b7c62ea31a218727bf67 AS engine
ARG TARGETARCH
WORKDIR /src
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl xz-utils \
 && rm -rf /var/lib/apt/lists/*
COPY rust-toolchain.toml Cargo.toml Cargo.lock ./
COPY crates/ crates/
COPY --chmod=755 deploy/container/build-engine.sh /usr/local/bin/build-engine
RUN --mount=type=cache,target=/usr/local/cargo/registry \
    --mount=type=cache,target=/src/target,id=tolva-engine-${TARGETARCH} \
    build-engine "${TARGETARCH}" /opt/tolva/bin

FROM --platform=$BUILDPLATFORM node:26.13.1-trixie-slim@sha256:abe7e5a82b61a8ef67b315b85497c9e65173387ccf2f4a029248184b8e020be5 AS tools
ARG TOOLS=""
ARG TARGETARCH
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl \
 && rm -rf /var/lib/apt/lists/*
COPY --chmod=755 deploy/container/tools.txt deploy/container/fetch-tools.sh /opt/tolva/
RUN /opt/tolva/fetch-tools.sh "${TOOLS}" "${TARGETARCH}" /opt/tolva/bin

FROM node:26.13.1-trixie-slim@sha256:abe7e5a82b61a8ef67b315b85497c9e65173387ccf2f4a029248184b8e020be5
ARG TOOLS=""
LABEL org.opencontainers.image.title="tolva" \
      org.opencontainers.image.description="The tolva daemon" \
      org.opencontainers.image.source="https://github.com/tolva-dev/tolva" \
      org.opencontainers.image.licenses="ISC"
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates git tini \
 && rm -rf /var/lib/apt/lists/*
COPY --chmod=755 deploy/container/tools.txt deploy/container/install-tools.sh /opt/tolva/
RUN /opt/tolva/install-tools.sh "${TOOLS}"
COPY --from=tools /opt/tolva/bin/ /usr/local/bin/
COPY --from=engine /opt/tolva/bin/tolva-metrics /usr/local/bin/tolva-metrics
COPY --from=build --chmod=755 /src/packages/cli/dist/tolva.js /opt/tolva/tolva.js
COPY --chmod=755 deploy/container/entrypoint.sh /usr/local/bin/tolva-entrypoint
RUN ln -s /opt/tolva/tolva.js /usr/local/bin/tolva \
 && mkdir -p /home/node/.config/tolva /home/node/.local/state/tolva /home/node/.cache/tolva/clones \
 && chown -R node:node /home/node

ENV HOME=/home/node \
    XDG_CONFIG_HOME=/home/node/.config \
    XDG_STATE_HOME=/home/node/.local/state \
    XDG_CACHE_HOME=/home/node/.cache
VOLUME ["/home/node/.config/tolva", "/home/node/.local/state/tolva", "/home/node/.cache/tolva", "/home/node/.cache/tolva/clones"]
# node, the base image's unprivileged user.
USER 1000:1000
WORKDIR /home/node
# SIGTERM drains the daemon: running work finishes, nothing new starts. Docker waits only 10 seconds
# by default before it kills the container; give it a stop grace (docker run --stop-timeout 1200,
# Compose stop_grace_period: 20m) as long as the systemd unit's TimeoutStopSec.
STOPSIGNAL SIGTERM
# GET /health turns 503 once no pass has finished for three sweep intervals (--interval).
HEALTHCHECK --interval=60s --timeout=10s --start-period=2m --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:7878/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
ENTRYPOINT ["/usr/bin/tini", "--", "/usr/local/bin/tolva-entrypoint"]
CMD ["operate:daemon", "--loops", "record,review,revise,land", "--health", "7878"]
