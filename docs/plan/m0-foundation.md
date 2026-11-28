# M0 Foundation

Set up the repository so later milestones only add behavior.

## Tasks

- [ ] pnpm workspace with `packages/{core,modules,agents,forge,cli,daemon,web}` (empty where unused)
- [ ] TypeScript project references, strict mode, ESM, Node and pnpm versions pinned
- [ ] ESLint, Prettier, Vitest with coverage, matching the factory's tooling versions
- [ ] CI workflow: lint, type check, tests with coverage, build on pull requests and `main`
- [ ] CI publishes artifacts in the [CI contract](../design/system/ci-contract.md) formats from the
      start, so tolva verifies itself in M2
- [ ] Dependabot for npm and GitHub Actions; branch protection on `main`
- [ ] `core` types: Signal, Task, Change, Verdict, Policy, RepoFacts, with JSON schemas
- [ ] `cli` skeleton: `category:command` naming with aliases, the JSON envelope with `effects`,
      exit codes, `--json`, `--dry-run`, `--input`, config loading from the three layers
- [ ] Publish `tolva@0.0.1` on npm with a working `tolva --version` to claim the name
- [ ] CONTRIBUTING.md with the development loop

## Decisions to make

- Whether internal packages are published under an npm scope or bundled into `tolva`. Leaning:
  bundle into `tolva` until third-party modules need a published module API package.
- CLI argument parser and config schema library. oclif is the first candidate: it supports
  `category:command` topics, aliases, and topic help ([CLI](../design/system/cli/README.md)).

## Exit criteria

- `pnpm install && pnpm test` passes on a fresh clone.
- CI is green on `main` and uploads the contract artifacts.
- `npx tolva --version` works from the registry.

## Out of scope

Any module, any GitHub write, any agent call.
