# Contributing

tolva is early (v0); see the [design](docs/design/README.md), the
[status](docs/support.md#status), and the [roadmap](https://github.com/tolva-dev/tolva/issues/125)
before proposing larger changes.

## Development loop

Requirements: Node.js (version in `.node-version`) and pnpm (version in `package.json`).

```sh
pnpm install
pnpm test          # unit tests
pnpm typecheck     # TypeScript in every package, as one program (tsconfig.json)
pnpm lint          # ESLint and Prettier, cached under node_modules/.cache
pnpm format        # fix lint and formatting
pnpm build         # bundle the CLI into packages/cli/dist/tolva.js
node scripts/tool-pins.ts  # pinned analysis tools against their latest releases
```

Test files share each vitest worker's module cache (`isolate: false`), so a test restores what it
changes in the process (environment variables, listeners, module state). Files that mock modules
(`vi.mock`, `vi.doMock`) run isolated in a project of their own, which `vitest.config.ts` finds.
Worktrees can share one Cargo build directory with `export CARGO_TARGET_DIR=~/.cache/tolva-target`.

The user docs site lives in `site/` (Astro Starlight). Its reference pages are generated from the
source; regenerate them after changing commands, configuration schemas, built-in rules, run log
event kinds, or decision topics (CI fails when they are stale):

```sh
pnpm --filter site gen     # regenerate site/src/content/docs/reference/
pnpm --filter site dev     # preview at http://localhost:4321/tolva/
pnpm --filter site build   # build into site/dist
```

The icons and the social preview are served from `docs/assets/brand`, the single source: `dev` and
`build` copy them into the generated (ignored) `site/public/`.

Run the CLI from source without building:

```sh
node packages/cli/src/main.ts repo:doctor
```

## Layout

| Path               | Contents                                                                         |
| ------------------ | -------------------------------------------------------------------------------- |
| `packages/plugin`  | The public plugin contract, published as `@tolva/plugin`                         |
| `packages/core`    | Contracts and pure logic without I/O: signals, verdicts, policy, run log events  |
| `packages/forge`   | The forge abstraction and normalized pull request state                          |
| `packages/agents`  | The agent-contract runtime: tasks, prompts, typed replies, processes             |
| `packages/cli`     | The `tolva` command, published to npm as one bundled file                        |
| `packages/plugins` | Built-in plugins: forges, CI, agents, reviewers, ecosystems, checks, and recipes |
| `examples`         | Example plugins, one per category, typechecked and tested                        |
| `docs/design`      | What tolva is and why                                                            |
| `docs/guides`      | How to set up the GitHub App and write plugins                                   |
| `site`             | The user docs site; brand in `site/brand.ts` and `site/src/styles/brand.css`     |

The full source tree is in [layout](docs/design/structure/layout.md).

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

### Releasing the metrics engine

The engine (`crates/tolva-metrics`) is released on its own, through the
[engine release workflow](.github/workflows/engine-release.yml), as the `@tolva/metrics-*` npm
packages and a `tolva-metrics-vX.Y.Z` GitHub release with every build and `SHA256SUMS`:

1. Bump `version` in `crates/tolva-metrics/Cargo.toml` and `tolvaMetricsVersion` in
   `packages/plugin/src/code-metrics.ts` together (a unit test compares them) and merge.
2. Optionally run **Actions → Engine release → Run workflow** on `main`: it builds every platform,
   checks the builds against the golden fixtures, and dry-runs the publish.
3. Push the tag: `git tag tolva-metrics-vX.Y.Z && git push origin tolva-metrics-vX.Y.Z`. The tag must
   name the crate's version. The workflow publishes each package not yet published with trusted
   publishing and provenance, attests the build provenance of the release assets, and creates the
   GitHub release.
4. Release the CLI as above: once their version is on npm, `release.yml` embeds the SHA-256 of
   every package from the engine release's `SHA256SUMS` (committed with the release, in
   `packages/cli/src/runtime/tools/embedded-checksums.ts`) and adds the packages as optional
   dependencies of `@tolva/cli`.

Before the first engine release, the owner of the `@tolva` npm scope publishes each package once by
hand (trusted publishing is configured on an existing package), then adds a trusted publisher to
each: repository `tolva-dev/tolva`, workflow `engine-release.yml`, environment `npm`.

## Conventions

- Conventional commit messages; pull requests are merged with merge commits.
- Small, single-purpose functions and files; public declarations first.
- Decisions made while implementing go back into the design documents in the same pull request.
