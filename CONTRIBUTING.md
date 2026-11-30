# Contributing

tolva is in its early milestones; see the [design](docs/design/README.md) and the
[plan](docs/plan/README.md) before proposing larger changes.

## Development loop

Requirements: Node.js (version in `.node-version`) and pnpm (version in `package.json`).

```sh
pnpm install
pnpm test          # unit tests
pnpm typecheck     # TypeScript in every package
pnpm lint          # ESLint and Prettier
pnpm format        # fix lint and formatting
pnpm build         # bundle the CLI into packages/cli/dist/tolva.js
node scripts/tool-pins.ts  # pinned analysis tools against their latest releases
```

Run the CLI from source without building:

```sh
node packages/cli/src/main.ts repo:doctor
```

## Layout

| Path               | Contents                                                    |
| ------------------ | ----------------------------------------------------------- |
| `packages/core`    | Shared types and JSON schemas: Signal, Verdict, Change, ... |
| `packages/cli`     | The `tolva` command, published to npm as one bundled file   |
| `packages/plugins` | Built-in plugins; `checks/<concern>` holds each module      |
| `packages/forge`   | GitHub access: repository, pull requests, tokens            |
| `examples`         | Example plugins, one per category, typechecked and tested   |
| `docs/design`      | What tolva is and why                                       |
| `docs/plan`        | Milestones and their tasks                                  |

Further packages from the [architecture](docs/design/structure/architecture.md) are added when a
milestone needs them.

## Releasing

Releases run entirely in CI through the [release workflow](.github/workflows/release.yml). npm
publishing uses trusted publishing with provenance, so no npm token is stored:

1. Open **Actions → Release → Run workflow** on `main` and choose `patch`, `minor`, or `major`.
2. The workflow requires a green CI run on that commit and bumps the version in
   `packages/cli/package.json` (and `packages/plugin`, released in lockstep).
3. It writes `CHANGELOG.md` from the Conventional Commits since the last `v*` tag, commits both as
   `chore(release): vX.Y.Z`, tags it, and pushes to `main`.
4. It builds and publishes `@tolva/cli` and `@tolva/plugin`, creates the GitHub release with the new
   changelog section as notes, and moves the major tag (`v0`) the gate action is used by.

The push in step 3 goes to a protected branch, so it uses the `RELEASE_TOKEN` secret: a
fine-grained token of a repository admin with **Contents: read and write** on `tolva-dev/tolva`.
Admins are not held to the required checks, which the release commit cannot have yet.

## Conventions

- Conventional commit messages; pull requests are merged with merge commits.
- Small, single-purpose functions and files; public declarations first.
- Decisions made while implementing go back into the design documents in the same pull request.
