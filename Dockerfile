# syntax=docker/dockerfile:1
# The tolva daemon: docs/guides/container.md. TOOLS selects optional analysis tools from
# deploy/container/tools.txt ("all", or names separated by spaces); the default image has none.

FROM --platform=$BUILDPLATFORM node:26.13.1-trixie-slim@sha256:abe7e5a82b61a8ef67b315b85497c9e65173387ccf2f4a029248184b8e020be5 AS build
ARG PNPM_VERSION=12.18.0
WORKDIR /src
RUN npm install --global --no-audit --no-fund "pnpm@${PNPM_VERSION}"
COPY . .
RUN pnpm install --frozen-lockfile --filter "@tolva/cli..." \
 && pnpm --filter @tolva/cli build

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
HEALTHCHECK --interval=60s --timeout=10s --start-period=2m --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:7878/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
ENTRYPOINT ["/usr/bin/tini", "--", "/usr/local/bin/tolva-entrypoint"]
CMD ["operate:daemon", "--loops", "record,review,revise,land", "--health", "7878"]
