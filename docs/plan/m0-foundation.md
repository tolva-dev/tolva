# M0 Foundation

Set up the repository so later milestones only add behavior.

## Tasks

- [x] pnpm workspace with `packages/core` and `packages/cli`; further packages are added when a
      milestone needs them
- [x] TypeScript strict mode, ESM, Node and pnpm versions pinned; packages export TypeScript
      sources and type-check independently
- [x] ESLint, Prettier, Vitest with coverage, matching the factory's tooling versions
- [x] CI workflow: lint, type check, tests with coverage, build, and a smoke test of the bundle
- [x] CI publishes `tolva-tests` (JUnit), `tolva-coverage` (lcov), and `tolva-sbom` (CycloneDX);
      `tolva-findings` waits for `quality:check --format sarif` in M1
- [x] Dependabot for npm and GitHub Actions, with actions pinned to commit SHAs
- [x] Branch protection on `main` requiring the CI check
- [x] `core` types: Signal, Task, Change, Verdict, Policy, RepoFacts, Envelope, with JSON schemas
- [x] `cli` skeleton: `category:command` naming with aliases, the JSON envelope with `effects`,
      exit codes, `--json`, `--dry-run`, `--input`, config loading from the three layers, and
      `repo:doctor` as the first command
- [x] Publish `@tolva/cli@0.0.1` on npm with a working `tolva --version`
- [x] CONTRIBUTING.md with the development loop

## Decisions

- Internal packages are bundled into the single published `tolva` file with esbuild, so the
  package has no runtime dependencies. A published module API package comes when third-party
  modules need it.
- Commands are routed by a small resolver on top of `node:util` `parseArgs` instead of oclif:
  oclif's file-based command discovery fights single-file bundling, and the resolver is about a
  hundred lines covering `category:command` names, aliases, and category help.
- Configuration and core types are validated with zod 4, which also generates the JSON schemas;
  YAML is parsed with `yaml`.
- Node.js 24 is the minimum supported version; development uses the version in `.node-version`.
- The npm package is `@tolva/cli`: npm rejects the unscoped name `tolva` as too similar to
  `konva` and `polka`. The command is still `tolva`, and the `@tolva` scope also holds future
  packages such as a module API.

## Exit criteria

- `pnpm install && pnpm test` passes on a fresh clone.
- CI is green on `main` and uploads the contract artifacts.
- `npx @tolva/cli --version` works from the registry.

## Out of scope

Any module, any GitHub write, any agent call.
