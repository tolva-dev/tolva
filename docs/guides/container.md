# Running the daemon in a container

The tolva image runs [`operate:daemon`](../design/interfaces/cli/operate.md#operatedaemon) with Node
and git. It carries no secrets: the GitHub credential comes in through the environment or a secret
file, and agent CLIs are layers you add with their own logins.

## Images

Each release publishes two images to GHCR, for `linux/amd64` and `linux/arm64`, with build
provenance and an SBOM attached:

| Image                                     | Contents                                                       |
| ----------------------------------------- | -------------------------------------------------------------- |
| `ghcr.io/tolva-dev/tolva:<version>`       | tolva, Node, git                                               |
| `ghcr.io/tolva-dev/tolva:<version>-tools` | The same plus every optional analysis tool (about 300 MB more) |

`<version>` is `0.4.1`, `0.4`, or `0`. Verify an image's provenance with
`gh attestation verify oci://ghcr.io/tolva-dev/tolva:<version> --owner tolva-dev`.

The image runs as the unprivileged `node` user (uid 1000) under `tini`, with this command:

```
tolva operate:daemon --loops record,review,revise,land --health 7878
```

Arguments after the image name replace it, so `docker run ... ghcr.io/tolva-dev/tolva repo:doctor`
runs any other command. Keep `--health 7878` when you replace the daemon's options: the image's
health check reads `GET /health` on that port inside the container.

## Volumes

| Path in the container            | Holds                                   | Lose it and                       |
| -------------------------------- | --------------------------------------- | --------------------------------- |
| `/home/node/.config/tolva`       | The owner config (`config.yml`)         | tolva has no repositories to run  |
| `/home/node/.local/state/tolva`  | The run log (`runs.sqlite`)             | History and rates start over      |
| `/home/node/.cache/tolva`        | Tool output cache                       | Checks run their tools again      |
| `/home/node/.cache/tolva/clones` | The daemon's clones of the repositories | Clones are made again from GitHub |

Only the config and the run log are worth backing up; the daemon rebuilds the rest from GitHub
state. Volumes mounted from the host must be writable by uid 1000.

## Credentials

Nothing secret is baked into the image; pass one of these at run time:

- **A user token**: `GH_TOKEN`, or `GH_TOKEN_FILE` naming a file (a Docker or Compose secret) the
  entrypoint reads it from.
- **A GitHub App** ([app guide](github-app.md)): `TOLVA_APP_ID` and `TOLVA_APP_PRIVATE_KEY_PATH`
  pointing at the mounted key. These override `github.app` in the owner config, whose
  `privateKeyPath` is a path on the machine that ran `operate:app`.

The token is never handed to the tools tolva runs.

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

`--stop-timeout` lets the daemon drain running work on `docker stop`, as `TimeoutStopSec` does for
the [systemd unit](../../deploy/systemd/tolva.service). Follow it with `docker logs -f tolva` (JSON
Lines) and read the run log with `docker exec tolva tolva operate:log --limit 20`.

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

## Analysis tools

Checks skip a module whose tool is missing, so the plain image runs the checks that need no tool.
The `-tools` image adds every tool in [`deploy/container/tools.txt`](../../deploy/container/tools.txt)
at the version tolva pins: hadolint, actionlint, shellcheck, gitleaks, osv-scanner, cargo-machete,
zizmor, jscpd, knip, and lizard. Build an image with a subset through the `TOOLS` build argument:

```sh
docker build -t tolva:local --build-arg TOOLS="gitleaks osv-scanner actionlint" .
```

Release binaries are checked against the SHA-256 in `tools.txt`; jscpd and knip come from npm and
lizard from PyPI at their pinned versions. Alternatively set `tools.fetch: true` in the owner config
and the daemon fetches the npm tools with `npx` when it first needs them.

## Agent CLIs

The `review`, `revise`, `learn`, and `improve` loops call an agent runner (Claude Code or Codex).
Neither is in the image: they are large, change often, and need their own logins. Add the ones you
use in a layer of your own:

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
