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
| `packages/modules` | Built-in modules: providers and rules for each concern      |
| `packages/forge`   | GitHub access: repository, pull requests, tokens            |
| `docs/design`      | What tolva is and why                                       |
| `docs/plan`        | Milestones and their tasks                                  |

Further packages from the [architecture](docs/design/system/architecture.md) are added when a
milestone needs them.

## Releasing

Releases run entirely in CI through the [release workflow](.github/workflows/release.yml), with npm
trusted publishing and provenance and no stored tokens:

1. Open **Actions → Release → Run workflow** on `main` and choose `patch`, `minor`, or `major`.
2. The workflow requires a green CI run on that commit, computes the version from the latest `v*`
   tag, tests, builds, publishes `@tolva/cli`, and creates the tag and the GitHub release with
   generated notes.

The `version` in `packages/cli/package.json` is set during the release and is not committed.

## Conventions

- Conventional commit messages; pull requests are merged with merge commits.
- Small, single-purpose functions and files; public declarations first.
- Decisions made while implementing go back into the design documents in the same pull request.
