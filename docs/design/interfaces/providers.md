# Providers

Modules and coding agents sit behind contracts, but most other things tolva talks to do not: they
are an interface with one implementation plus vendor checks in the stages, and a plugin can add only
modules. Adding GitLab, a CI service, a reviewer, an update bot, or a language should be one
registered implementation, from tolva or from a plugin, and no stage should change.

| Category       | Today                            | Where the vendor leaks                                                                     |
| -------------- | -------------------------------- | ------------------------------------------------------------------------------------------ |
| Forge          | `Forge` interface, GitHub only   | `mergeableState` strings in land and revise; `githubForge` in `originForge`; token sources |
| CI             | no interface                     | artifacts through the forge; `GITHUB_EVENT_PATH` in `verify --ci`; Actions-only recipes    |
| Agents         | `Agent` and a factory map        | closed `'claude' \| 'codex'` union                                                         |
| Reviewers      | none                             | `'tolva' \| 'coderabbit'` union and config enum                                            |
| Update bots    | none                             | author regex in `originOf`; rebase requests in `repairFor`; only `dependabot.yml` fixes    |
| Ecosystems     | tables in core, modules, and cli | language `if`s; dependency review npm and Actions only; `runtimeModule(extra)` id clash    |
| Report formats | `ReportFormat` registry          | none: modules and Verify read parsed reports from the registry                             |

## Registries

One registry per category. Each entry has an `id`, unique within its category, and implements a
small contract; stages look entries up by what they need (the forge that matches `origin`, the
ecosystems whose markers are present) and never by vendor name.

### ForgeProvider

```ts
interface ForgeProvider {
  id: string; // 'github'
  matches(remote: string): RepoRef | undefined; // parses the origin URL
  credential(repo: RepoRef, sources: CredentialSources): Promise<Credential>;
  open(repo: RepoRef, credential: Credential): Forge; // the existing Forge, normalized below
  cloneUrl(repo: RepoRef): string;
}

type Mergeability = 'clean' | 'behind' | 'conflict' | 'blocked' | 'unknown';
type GateState = 'pending' | 'success' | 'failure' | 'error' | 'neutral' | 'skipped';
type Gate = { name: string; state: GateState; title?: string; url?: string }; // status or check run
```

`PullRequestDetails` carries `mergeability` instead of `mergeableState`; `checks(sha)` returns
gates, one concept for what GitHub splits into commit statuses and check runs; `setStatus` takes a
`GateState`. Example: `github` maps `clean`, `unstable`, and `has_hooks` to `clean`, `dirty` to
`conflict`, `behind` and `blocked` as they are, and a `null` mergeable to `unknown`; reads
`GH_TOKEN`, `GITHUB_TOKEN`, `gh auth token`, or the App installation; and is the only place
`mergeable_state` appears. Land's `nextStep` and revise's `decide` branch on `Mergeability`.

### CiProvider

```ts
interface CiProvider {
  id: string; // 'github-actions'
  detect(fs: FileSystem): Promise<boolean>; // feeds RepoFacts.ci
  artifacts(forge: Forge, sha: string): ArtifactSource; // where CI published the contract
  event(env: Env): Promise<CiEvent | undefined>; // for --ci: which pull request and head
  summary(env: Env, markdown: string): Promise<void>; // the job summary, if the CI has one
  recipe(steps: RecipeStep[]): string; // init: a workflow in this CI's syntax
}
```

Example: `github-actions` detects `.github/workflows/*.yml`, downloads artifacts through the Actions
API, reads `GITHUB_EVENT_PATH`, appends to `GITHUB_STEP_SUMMARY`, and renders recipe steps as a job.
`circleci` can start with `detect` alone, which is what it supports today. The
[CI contract](ci-contract.md) stays the same: artifact names and formats do not depend on the CI.

### AgentRunner

```ts
interface AgentRunner {
  id: string; // 'claude'
  command: string; // must be on the PATH to be picked
  envPrefixes?: string[]; // its own login and configuration variables: 'ANTHROPIC_', 'CLAUDE_'
  create(env: Record<string, string>): Agent; // runs the agent contract's task, returns its report
}
```

Built in: `claude` and `codex`, in `packages/plugins/agents/`. `@tolva/agents` keeps the runtime
(the `Agent` contract, the process runner, the environment allowlist, typed output); each runner
gets the base allowlist plus its own `envPrefixes`, and forge credentials are dropped regardless. `AgentName` becomes `string`, `agents.order` in the owner config
names runner ids, and `pickAgents` filters the registry instead of a fixed map. A runner implements
the [agent contract](agent-contract.md); tolva still owns every write.

### ExternalReviewer

```ts
interface ExternalReviewer {
  id: string; // 'coderabbit'
  read(forge: Forge, pull: number, head: string): Promise<ReviewOutcome | 'waiting'>;
}
```

Example: `coderabbit` waits until its `CodeRabbit` gate leaves `pending`, reports `error` when the
gate is not `success`, and turns open, current comments by `coderabbitai[bot]` into findings by
their severity label ([integrations](integrations.md#coderabbit)). Refutation is not part of the
contract: tolva runs it on any reviewer's findings when `review.refuteExternal` is set. `tolva`
stays the own reviewer and is not an entry; `review.code` accepts `tolva` plus any registered id.

### UpdateBot

```ts
interface UpdateBot {
  id: string; // 'dependabot'
  owns(pull: { author: string; headRef: string }): boolean; // origin: dependency
  rebase(pull: PullRequestDetails): Repair | undefined; // a comment or a body edit
  config?: { detect(fs: FileSystem): Promise<boolean>; fix?: Rule['fix'] };
}
```

Built in: `dependabot` (author `dependabot[bot]`, comments `@dependabot rebase`, owns the
`repository/uncovered-ecosystem` fix to `.github/dependabot.yml`) and `renovate` (author
`renovate[bot]`, ticks the `rebase-check` box). `originOf` asks the bots, so a new bot gets the
dependency budget and land rules without touching Verify.

### Ecosystem

An ecosystem bundles the language-specific parts that are scattered today. Each part is optional.

```ts
interface Ecosystem {
  id: string; // 'javascript'
  markers?: Marker[]; // facts: file or glob → language, package manager, test runner
  runtimes?: RuntimeSpec[]; // version files, setup key, images, end-of-life lines
  lockfiles?: { path: string; parse(text: string): Locked[] }[];
  linterConfigs?: string[]; // config file prefixes manifest conformance looks for
  updateEcosystems?: Record<string, string>; // package manager → Dependabot ecosystem
  ciRecipes?: CiRecipe[]; // steps that test it and write lcov and JUnit
  dependencyUpdates?: DependencyUpdateReader; // manifest diff → updates, plus upstream facts
}
```

| Part                | Read by                             | Today                                         |
| ------------------- | ----------------------------------- | --------------------------------------------- |
| `markers`           | `detectFacts`                       | `markers` in `core/src/facts/facts-detect.ts` |
| `runtimes`          | `runtime` module                    | `specs.ts`, plus `runtimeModule(extra)`       |
| `lockfiles`         | `lockfiles` provider                | `parsers` in `modules/src/lockfile`           |
| `linterConfigs`     | `manifest/conformance`              | `linterConfigs` table                         |
| `updateEcosystems`  | `repository/uncovered-ecosystem`    | `ecosystemsByFact` table                      |
| `ciRecipes`         | `tolva init` (rendered by the CI)   | `ciRecipes` in `cli/.../init/ci-recipes`      |
| `dependencyUpdates` | dependency review in `stage:review` | npm and Actions in `core/dependency-updates`  |

Example: `ruby` declares `Gemfile` and `Gemfile.lock` markers, the Ruby runtime spec,
`.rubocop.yml` and `.standard.yml` linter configs, `bundler` → `bundler`, and nothing else until a
lockfile parser or recipe is written. Modules read the merged parts through their context, so a
plugin ecosystem extends them all at once.

### ReportFormat

```ts
interface ReportFormat<Record> {
  id: string; // 'cobertura'
  artifact: string; // 'tolva-coverage' | 'tolva-tests' | 'tolva-findings' | 'tolva-sbom'
  sniff(path: string, text: string): boolean; // by extension and root element
  parse(text: string): Record[]; // the artifact's normalized shape; a throw counts as none
}

interface ReportSource {
  read(artifact: ReportArtifact): Promise<ReportShapes[ReportArtifact][]>;
}
```

The artifact names (`reportArtifacts`) and their normalized shapes (`FileCoverage`, `TestCase`,
`ToolFinding`, `SbomComponent`) are tolva's own contract and live in `@tolva/plugin`. Each file of
an artifact is parsed by the first format of that artifact whose `sniff` accepts it. Providers read
`ProviderContext.reports`; the cli builds the source from the registry's formats. Example:
`tolva-coverage` has `lcov` and `cobertura`; the coverage provider and Verify's patch coverage read
normalized coverage, so neither knows a format.

## Plugins and built-ins

`Plugin` is `{ name, modules?, forges?, ci?, agents?, reviewers?, bots?, ecosystems?, reports? }`,
each an array of the contracts above; a plugin needs a non-empty name and at least one of them, so
existing module plugins keep working. The contracts live in `@tolva/plugin`, which has no
dependencies: where an entry hands back a host type (the `Forge`, an `Agent`, a `ReviewOutcome`),
the contract takes it as a type parameter and the cli's registry fixes it.

Built-ins are plugins. The cli builds one registry per command from the default set first, then
`plugins:` from the owner config, then from the repository's `.tolva/config.yml`, then the
repository's own `rules:`; the built-ins go through the same merge as any other plugin.

| Built-in plugin                      | Entries                                                           |
| ------------------------------------ | ----------------------------------------------------------------- |
| `@tolva/modules`                     | every module in [catalog.md](../stages/improve/catalog.md)        |
| `@tolva/forge`                       | forge `github`                                                    |
| `@tolva/plugin-agents-claude`        | agent `claude`                                                    |
| `@tolva/plugin-agents-codex`         | agent `codex`                                                     |
| `@tolva/plugin-reviewers-coderabbit` | reviewer `coderabbit`                                             |
| `@tolva/plugin-bots-dependabot`      | update bot `dependabot`                                           |
| `@tolva/plugin-bots-renovate`        | update bot `renovate`                                             |
| `@tolva/plugin-reports-*`            | report formats `lcov`, `cobertura`, `junit`, `sarif`, `cyclonedx` |

No CI provider or ecosystem is registered yet; those categories are read once their
tables move behind the registry. The other built-in plugins wrap code that still lives in those
packages until it moves to `packages/plugins/`. Nothing outside `packages/plugins/` imports a plugin
except the cli's built-in list in `cli/src/runtime/builtins/` (`no-restricted-imports` in
`eslint.config.js`): concrete parts are reached through the registry.

- **Collisions.** Two entries with one id in one category are an error naming both plugins, as for
  modules today; there is no silent override.
- **Precedence.** Where several entries could answer (two forges match a remote, two CI providers
  detect), the first in load order wins: built-ins, then owner plugins, then repository plugins.
- **Runtimes.** A plugin adds a runtime as `ecosystems: [{ id, runtimes: [spec] }]`. The single
  `runtime` module reads every registered spec, so `runtimeModule(extra)` and its duplicate
  module id go away.

## Trust

Every entry is code running with the caller's permissions, and the [module plugin](modules.md#trust)
rule applies unchanged: `improve`, `land`, and the daemon load plugins from the owner config and the
default branch's `.tolva/config.yml`, so only merged plugin code runs. Forge and bot entries return
normalized values and intents; every write still goes through the [writer](../structure/writes.md).

## Vendor strings stay at the boundary

Providers convert mergeability, gate states, check names, bot authors, rebase syntax, and event
payloads on the way in and out; stages, verdict rules, and the run log see only normalized values
and registry ids. `dirty`, `dependabot[bot]`, or `GITHUB_STEP_SUMMARY` outside a provider is a bug.

## Migration

Smallest first; each step is one pull request that moves the bypasses behind the registry and keeps
behavior.

| Step | Category    | Bypass sites to remove                                                                                                                                |
| ---- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Plugin      | `Plugin` and `pluginIssues` accept every category; one registry in the cli loads built-ins first (done)                                               |
| 2    | Agents      | `AgentName` union, `factories` and `defaultOrder` in `cli/src/agents.ts` (done); runners in `packages/plugins/agents/` (done)                         |
| 3    | Reviewers   | `Reviewer` union and `name === 'coderabbit'` in `review/reviewers.ts`, config enum (done; CodeRabbit is `plugins/reviewers/coderabbit`)               |
| 4    | Update bots | `plugins/bots/*` own authors and rebase requests; every stage asks the loaded registry (done). The dependabot fix stays in `modules` (no registry)    |
| 5    | Ecosystems  | facts markers, `RuntimeSpec` list and `runtimeModule`, lockfile parsers, linter configs, `ecosystemsByFact`, CI recipes, `DependencyUpdate.ecosystem` |
| 6    | Reports     | artifact parsers imported by `verify/patch.ts` and `record.ts` (done: `plugins/reports/*`; modules read `ProviderContext.reports`)                    |
| 7    | CI          | `forge.artifact`, `verify/ci.ts`, recipe rendering in `init/workflow.ts`                                                                              |
| 8    | Forge       | `mergeableState` in `land/steps.ts` and `revise/decide.ts`, `CommitState`, `daemon/clone.ts` URLs, token sources                                      |

The history store is left out: it is tolva's own storage, not an external component.

## Open questions

- `Forge` has about forty methods, and issues, labels, and the hold switch may not map one to one
  on GitLab or Bitbucket; whether to split it is decided with the second forge, not before.
