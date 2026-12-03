---
title: Running the daemon in a container
description: Run operate:daemon from the tolva image, with volumes for its state, credentials at run time, a health check, and a drain on stop.
sidebar:
  order: 8
---

The tolva image runs [`operate:daemon`](../getting-started/daemon.md) with Node, git, and tolva's
metrics engine. It carries no secrets: the GitHub credential comes in through the environment or a
secret file, and agent CLIs are layers you add with their own logins.

## Images

Each release publishes two images to GHCR, for `linux/amd64` and `linux/arm64`, with build
provenance and an SBOM attached:

| Image                                     | Contents                                                                                     |
| ----------------------------------------- | -------------------------------------------------------------------------------------------- |
| `ghcr.io/tolva-dev/tolva:<version>`       | tolva, tolva-metrics, Node, git                                                              |
| `ghcr.io/tolva-dev/tolva:<version>-tools` | The same plus every optional analysis tool tolva can bring (about 1 GB more, mostly Semgrep) |

`<version>` is `0.4.1`, `0.4`, or `0`. Verify an image's provenance with
`gh attestation verify oci://ghcr.io/tolva-dev/tolva:<version> --owner tolva-dev`.

tolva-metrics, the engine behind `complexity`, `duplicates`, `metrics`, `smells`, and the import
graph, is built from the repository's `crates/` with the Rust toolchain `rust-toolchain.toml` pins,
in a build stage that leaves only the executable behind.

The image runs as the unprivileged `node` user (uid 1000) under `tini`, with this command:

```
tolva operate:daemon --loops record,review,revise,land --health 7878
```

Arguments after the image name replace it, so `docker run ... ghcr.io/tolva-dev/tolva repo:doctor`
runs any other command. Keep `--health 7878` when you replace the daemon's options: the image's
health check reads `GET /health` on that port inside the container.

## Volumes

| Path in the container            | Holds                                           | Lose it and                       |
| -------------------------------- | ----------------------------------------------- | --------------------------------- |
| `/home/node/.config/tolva`       | The owner config (`config.yml`)                 | tolva has no repositories to run  |
| `/home/node/.local/state/tolva`  | The run log and the status file (`daemon.json`) | History and rates start over      |
| `/home/node/.cache/tolva`        | Tool output cache                               | Checks run their tools again      |
| `/home/node/.cache/tolva/clones` | The daemon's clones of the repositories         | Clones are made again from GitHub |

Only the config and the run log are worth backing up; the daemon rebuilds the rest from GitHub
state. Volumes mounted from the host must be writable by uid 1000. Set `TOLVA_DAEMON_STATUS` to move
the status file elsewhere.

Worktrees live in the container's `/tmp`. The entrypoint removes the ones an earlier run of the
same container left there, since nothing of tolva runs yet when it starts; the daemon then prunes
them from its clones.

## Credentials

Nothing secret is baked into the image; pass one of these at run time:

- **A user token**: `GH_TOKEN` or `GITHUB_TOKEN`, or `GH_TOKEN_FILE` naming a file (a Docker or
  Compose secret) the entrypoint reads it from.
- **A GitHub App** ([identity](../getting-started/identity.md)): `TOLVA_APP_ID` and
  `TOLVA_APP_PRIVATE_KEY_PATH` pointing at the mounted key. These override `forges.github.app` in
  the owner config, whose `privateKeyPath` is a path on the machine that ran `operate:app`.

The token is never handed to the tools or agents tolva runs.

## docker run

```sh
docker run -d --name tolva --restart unless-stopped \
  -v "$HOME/.config/tolva:/home/node/.config/tolva" \
  -v tolva-state:/home/node/.local/state/tolva \
  -v tolva-cache:/home/node/.cache/tolva \
  -e GH_TOKEN_FILE=/run/secrets/gh_token \
  -v "$HOME/.secrets/tolva-gh-token:/run/secrets/gh_token:ro" \
  --stop-timeout 1200 \
  ghcr.io/tolva-dev/tolva:0
```

Follow it with `docker logs -f tolva` (JSON Lines), see what it is doing with
`docker exec tolva tolva operate:status`, and read the run log with
`docker exec tolva tolva operate:log --limit 20`.

## Compose

```yaml
services:
  tolva:
    image: ghcr.io/tolva-dev/tolva:0
    restart: unless-stopped
    stop_grace_period: 20m
    command: [operate:daemon, --loops, 'record,review,revise,land', --jobs, '2', --health, '7878']
    environment:
      TOLVA_APP_ID: '123456'
      TOLVA_APP_PRIVATE_KEY_PATH: /run/secrets/tolva_app_key
    secrets: [tolva_app_key]
    volumes:
      - ./config:/home/node/.config/tolva
      - state:/home/node/.local/state/tolva
      - cache:/home/node/.cache/tolva

secrets:
  tolva_app_key:
    file: ./tolva.private-key.pem

volumes:
  state:
  cache:
```

With a user token instead, set `GH_TOKEN_FILE: /run/secrets/gh_token` and a `gh_token` secret.

## Health

The image's `HEALTHCHECK` asks `GET /health` every minute, after a two-minute start period. It turns
unhealthy once no pass has finished for three sweep intervals (`--interval`, 300 seconds by default)
plus a minute, or when the daemon is not serving the port at all. `GET /status` on the same port,
`operate:status`, and the status file give the full picture: loops, queue, running and stuck work,
forge quotas, and budgets. The port listens on 127.0.0.1 inside the container only; publish nothing.

## Stopping and updating

The image's stop signal is SIGTERM, which drains the daemon: it starts nothing new, lets running
work finish, and exits. Docker waits only 10 seconds before it kills a container, so always give a
stop grace: `--stop-timeout 1200` or `stop_grace_period: 20m`, as long as the systemd unit's
`TimeoutStopSec`. Work killed when the grace runs out is not lost: the daemon works from GitHub
state, so the next container picks it up again on a later pass.

To update, stop the container (which drains it) and start one from the new image:

```sh
docker stop tolva && docker rm tolva   # waits up to --stop-timeout for running work
docker pull ghcr.io/tolva-dev/tolva:0  # then the docker run above again
docker compose pull && docker compose up -d   # or, with Compose
```

`docker exec tolva tolva operate:daemon --drain` drains it from inside as well, but the container
ends with the daemon, which cuts that exec off too, and with `--restart unless-stopped` or `always`
Docker starts it again at once; prefer `docker stop`.

## Analysis tools

Checks skip a module whose tool is missing, so the plain image runs the checks that need no tool
beyond tolva-metrics. The `-tools` image adds every tool in
[`deploy/container/tools.txt`](https://github.com/tolva-dev/tolva/blob/main/deploy/container/tools.txt)
at the version tolva pins: hadolint, actionlint, shellcheck, gitleaks, osv-scanner, cargo-machete,
zizmor, jscpd, knip, lizard, ruff, and Semgrep. golangci-lint is left out, since it needs a Go
toolchain; add both in a layer of your own. Build an image with a subset through the `TOOLS` build
argument:

```sh
docker build -t tolva:local --build-arg TOOLS="gitleaks osv-scanner actionlint" .
```

Release binaries are checked against the SHA-256 in `tools.txt`, the same as tolva's own CI checks
for the ones it installs; jscpd and
knip come from npm, and lizard, ruff, and Semgrep from PyPI, at their pinned versions.
Alternatively set `tools.fetch: true` in the owner config and the daemon fetches the npm tools with
`npx` when it first needs them (the PyPI tools need `uv`, which the image does not carry).

## Agent CLIs

The `review`, `revise`, `learn`, `improve`, and `build` loops call an agent runner (Claude Code or
Codex). Neither is in the image: they are large, change often, and need their own logins. Add the
ones you use in a layer of your own:

```dockerfile
FROM ghcr.io/tolva-dev/tolva:0
USER root
RUN npm install --global --no-audit --no-fund @anthropic-ai/claude-code@<version> @openai/codex@<version>
USER 1000:1000
```

Then give each its credential at run time, never in the image:

- **Claude Code**: `ANTHROPIC_API_KEY`, or `CLAUDE_CODE_OAUTH_TOKEN` from `claude setup-token`.
- **Codex**: `OPENAI_API_KEY`, or a mounted `/home/node/.codex/auth.json` from `codex login`.

Without an agent CLI, run the loops that need none, for example `--loops record,land`.
