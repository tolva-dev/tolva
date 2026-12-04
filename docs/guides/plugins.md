# Writing tolva plugins

Everything concrete in tolva is a plugin: the checks, GitHub, Claude and Codex, CodeRabbit,
Copilot code review and Greptile, Dependabot and Renovate, the languages, the CI services, and the
report formats. A plugin of your own adds to the same registries the built-ins fill, and no stage
changes. This guide explains how tolva loads plugins and what it trusts them with, then walks
through each category with a minimal example. Every example is a file under [examples/plugins](../../examples/plugins), typechecked
against `@tolva/plugin` by `pnpm typecheck` and loaded by the cli's tests.

- [What a plugin is](#what-a-plugin-is)
- [How tolva loads plugins](#how-tolva-loads-plugins)
- [Trust](#trust)
- Categories, by their `Plugin` field:

  | Field                               | Category                                             |
  | ----------------------------------- | ---------------------------------------------------- |
  | `modules`                           | [check module](#check-module)                        |
  | `ecosystems`                        | [ecosystem](#ecosystem)                              |
  | `ci`                                | [CI provider](#ci-provider)                          |
  | `forges`                            | [forge](#forge)                                      |
  | `agents`                            | [agent runner](#agent-runner)                        |
  | `reviewers`                         | [external reviewer](#external-reviewer)              |
  | `bots`                              | [update bot](#update-bot)                            |
  | `reports`                           | [report format](#report-format)                      |
  | `notifiers`                         | [notifier](#notifier)                                |
  | `events`                            | [event kind](#event-kind)                            |
  | `topics`, `asks`                    | [decision topic](#decision-topic) and its askers     |
  | `releaseRegistries`                 | [release registry](#tool-requirement), for tool pins |
  | `workTypes`, `taskKinds`, `recipes` | [work type, task kind, and recipe](#recipe)          |
  | `producers`                         | [producer](#producer), for `tolva measure`           |

  A tool requirement is not a category: a module's providers declare it
  ([tool requirement](#tool-requirement)).

- [Testing](#testing)
- [Versioning and compatibility](#versioning-and-compatibility)

## What a plugin is

A plugin is a module whose default export (or `plugin` export) is a `Plugin`:

```ts
interface Plugin {
  name: string; // 'tolva-plugin-gleam'
  modules?: Module[]; // checks: providers and rules
  forges?: ForgeProvider[];
  ci?: CiProvider[];
  agents?: AgentRunner[];
  reviewers?: ExternalReviewer[];
  bots?: UpdateBot[];
  ecosystems?: Ecosystem[];
  reports?: ReportFormat[];
  notifiers?: Notifier[];
  events?: EventKindSpec[];
  topics?: Topic[]; // decision topics
  asks?: Asker[]; // ask decisions of the plugin's topics
  releaseRegistries?: ReleaseRegistry[]; // where tools publish new versions, for tool pins
  workTypes?: WorkType[]; // kinds of work, each done by one recipe
  taskKinds?: TaskKind[]; // kinds of agent task recipe steps name
  recipes?: Recipe[]; // ordered agent and deterministic steps that do work types
  producers?: Producer[]; // measurements and the artifacts they output, for tolva measure
}
```

It needs a non-empty `name` and at least one category, and every entry needs an `id` unique within
its category. One plugin may fill several categories: the built-in `github-actions` plugin is a CI
provider and two check modules. The contracts and helpers are the
[`@tolva/plugin`](../../packages/plugin) package, which has no dependencies; `definePlugin` returns
its argument and only exists to type it.

```ts
import { definePlugin } from '@tolva/plugin';

export default definePlugin({ name: 'tolva-plugin-example', modules: [exampleModule] });
```

Packages are named `tolva-plugin-<name>` or `@scope/tolva-plugin-<name>`. Ship TypeScript or
JavaScript; tolva imports a local `.ts` file through Node's type stripping, but Node does not strip
types inside `node_modules`, so a published package ships JavaScript.

## How tolva loads plugins

Every command builds one registry per run, in this order:

1. **Built-ins**, the plugins under `packages/plugins/` (the check modules, forge `github`, agents
   `claude` and `codex`, reviewers `coderabbit`, `copilot`, and `greptile`, bots `dependabot` and
   `renovate`, the report formats, CI providers `circleci` and `github-actions`, and the ecosystems).
2. **Owner plugins**: `plugins:` in the owner config (`$TOLVA_CONFIG`, else
   `$XDG_CONFIG_HOME/tolva/config.yml`, else `~/.config/tolva/config.yml`), for every repository.
3. **Repository plugins**: `plugins:` in the repository's `.tolva/config.yml`.
4. The repository's own pattern `rules:`, as the module `local`.

```yaml
# .tolva/config.yml
plugins:
  - tolva-plugin-gleam # a package, resolved from the repository's node_modules
  - ./tools/tolva/rules.ts # a file, resolved from the repository root
modules:
  final-newline: false # settings and switching off work as for built-in modules
```

Load order is the precedence where several entries could answer: the first forge whose `matches`
accepts the origin, the first CI provider with an event, the first applicable CI steps (`ciRecipes`). Two entries
with one id in one category are an error naming both plugins; a plugin cannot override a built-in,
it adds next to it.

Commands that judge a pull request (`stage:verify`, `stage:review`, `stage:revise`, `stage:land`)
read `.tolva/config.yml` from the pull request's **base branch**, so a pull request cannot change the
plugin list, or any other policy, it is judged by. `stage:improve` and the daemon measure the
default branch. A plugin path such as `./tools/tolva/rules.ts` then loads from that branch too:
tolva copies the file, the files it imports by relative path, and the nearest `package.json` files
out of the base commit into a scratch directory and imports the copy, so a checkout that edits the
plugin still runs the merged version. Only literal relative imports are followed (`import`,
`export ... from`, `import('./x.ts')`, `require('./x.cjs')`; `new URL('./data', import.meta.url)`
is copied when present); a relative import missing from the base commit, or a path outside the
repository, stops the command. A package name resolves from the `node_modules` installed on the
machine, as do bare imports inside a copied plugin: that code is whatever was installed, not what
the pull request or the base branch pins, so install from the base branch's lockfile.

`tolva repo:modules` lists the modules of the loaded registry and whether each applies; a plugin
that fails to load or has the wrong shape stops the command with the reason
(`plugin ./x.ts: tolva-plugin-x forge github needs id, matches, and open`).

## Trust

A plugin is code that runs with the permissions of whoever runs tolva.

- **Only merged plugin code runs unattended.** `improve`, `land`, and the daemon take the plugin
  list from the owner config and the default or base branch, and load relative plugin files from
  that branch's commit, not the checkout. Running `tolva quality:check` without `--diff` in a
  checkout of an untrusted pull request runs that pull request's plugins, as running its tests would.
- **CI is no new exposure.** The gate already runs the pull request's code, so a plugin changed in
  the pull request runs with the same rights as its tests.
- **Plugins return values; tolva writes.** Forges, bots, reviewers, and rules return normalized
  values, intents, and file edits. Comments, commits, pushes, reviews, and merges go through tolva's
  [writer](../design/structure/writes.md); a fix command runs in a worktree with a timeout and
  without forge credentials, and an agent gets only the environment variables its runner names.
- **Vendor strings stay inside the plugin.** Translate states, bot names, and event payloads at the
  boundary; stages see only normalized values and registry ids.
- **Tools never come from the repository.** A module's local tools resolve from the owner's PATH,
  never from the repository under review, and a tool that runs the repository's code needs the
  repository's opt-in (`requires.optIn`).

## Check module

A module packages the deterministic knowledge about one concern. Providers do the I/O once per
commit; rules are pure functions of provider output, facts, and the module's config section; a
rule's `fix` repairs one signal with file edits or ecosystem commands, and its `brief` lets an agent
repair what has no deterministic fix. Verify uses the rules to block new signals on a change, and
Improve to burn down the existing ones. Contract: [modules](../design/interfaces/modules.md).

[examples/plugins/check/index.ts](../../examples/plugins/check/index.ts):

```ts
const files: Provider<TextFile[]> = {
  id: 'final-newline-files',
  async run({ fs }) {
    const paths = await fs.glob('**/*.{md,ts,js,json,yml,yaml}');
    const texts = await Promise.all(paths.map((path) => fs.read(path)));
    return paths.map((path, index) => ({
      path,
      endsWithNewline: (texts[index] ?? '\n').endsWith('\n'),
    }));
  },
};

const missing: Rule = {
  id: 'final-newline/missing',
  summary: 'Text files that do not end with a newline',
  aspect: 'maintainability',
  severity: 'low',
  uses: [files.id],
  detect: (input) =>
    outputOf(input, files)
      .filter((file) => !file.endsWithNewline)
      .map((file) =>
        signalOf(missing, 'final-newline', {
          target: { kind: 'file', id: file.path },
          location: { path: file.path },
          message: 'No newline at the end of the file',
          key: [file.path],
          fixable: 'deterministic',
        }),
      ),
  fix: async (signal, { fs }) => {
    const path = signal.location?.path;
    const text = path === undefined ? undefined : await fs.read(path);
    return path === undefined || text === undefined ? [] : [{ path, content: `${text}\n` }];
  },
};

export const finalNewline: Module = {
  id: 'final-newline',
  summary: 'Text files end with a newline',
  appliesTo: () => true,
  providers: [files],
  rules: [missing],
};
```

- `signalOf` fills the rule, module, and severity and derives the fingerprint from `key`, which
  must identify the finding across commits (a path and a name, never a line number alone).
- `fixable` follows the rule: `deterministic` with `fix`, `agent` with only `brief`, else `none`.
- Rule ids are `<module>/<name>`; each rule becomes an indicator of its `aspect`.
- `requires.artifacts` skips the module when a CI artifact is missing; `ProviderContext.reports`
  hands providers the artifacts already parsed, so a module never parses lcov or JUnit itself.

The older [license header example](../../examples/tolva-plugin-license-header) is a module with an
agent brief and a config section.

## Ecosystem

An ecosystem bundles what tolva knows about one language. Every part is optional, and tolva reads
each part from every registered ecosystem in load order. Contract and readers:
[providers](../design/interfaces/providers.md#ecosystem).

| Part                | What it gives tolva                                                                                                                                                                                                      |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `markers`           | files whose presence sets `languages`, `packageManagers`, `testRunners`                                                                                                                                                  |
| `runtimes`          | where the runtime version is pinned and when release lines end, for `runtime`                                                                                                                                            |
| `lockfiles`         | lockfiles by name and their parsers, for lockfile and vulnerability rules                                                                                                                                                |
| `linters`           | linter configuration files, for `manifest/no-linter`                                                                                                                                                                     |
| `updateEcosystems`  | package manager or CI → update bot ecosystem, for `repository/uncovered-ecosystem`                                                                                                                                       |
| `ciRecipes`         | the CI steps that test it and write lcov and JUnit, for `tolva init`                                                                                                                                                     |
| `testFiles`         | test paths beyond `tests/` and `.test.`, for evidence, budgets, and tampering                                                                                                                                            |
| `dependencyUpdates` | which packages a diff bumps and what changed upstream, for the dependency review                                                                                                                                         |
| `commands`          | lockfile-only repair commands that deterministic fixes run                                                                                                                                                               |
| `coverage`          | the tests with coverage, so Improve can re-measure an agent's tests                                                                                                                                                      |
| `sourceExtensions`  | the extensions of source files, for `sourceFiles` (`types`, `metrics`)                                                                                                                                                   |
| `generatedSuffixes` | name endings of files its tools generate (`.d.ts`), which `isGenerated` skips                                                                                                                                            |
| `typeEscapes`       | how code escapes the type checker, for `types/escapes`                                                                                                                                                                   |
| `moduleRules`       | rules joined to a check module under its id, as JavaScript's `manifest` rules; with `feeds`, providers that feed rules the module has, as knip feeds `unused`; `lintRules` adds a linter and its rule to `lint`, as ruff |
| `runtimeConfigs`    | files that pin runtimes in setup steps or image tags, for `runtime`                                                                                                                                                      |
| `manifestEdits`     | how a manifest drops a dependency, for the `unused/dependency` fix                                                                                                                                                       |
| `commentMarkers`    | how comments start in its files, for `notes`                                                                                                                                                                             |

[examples/plugins/ecosystem/index.ts](../../examples/plugins/ecosystem/index.ts) adds Gleam, a
language tolva does not build in (the dependency reader is in
[updates.ts](../../examples/plugins/ecosystem/updates.ts)):

```ts
export const gleam: Ecosystem = {
  id: 'gleam',
  markers: [
    { file: 'gleam.toml', fact: 'languages', value: 'gleam' },
    { file: 'gleam.toml', fact: 'packageManagers', value: 'gleam' },
  ],
  runtimes: [gleamRuntime], // gleam.toml's version constraint, setup key, images, end-of-life lines
  lockfiles: [{ path: 'manifest.toml', packageManager: 'gleam', parse: parseManifest }],
  ciRecipes: [gleamRecipe],
  testFiles: [/_test\.gleam$/],
  dependencyUpdates: [hexUpdates],
  commands: [gleamCommands],
  sourceExtensions: ['gleam'],
};

const gleamCommands: PackageManagerCommands = {
  packageManager: 'gleam',
  tool: 'gleam', // fixes that need it are skipped, and repo:doctor warns, when it is missing
  syncLockfile: () => [{ command: 'gleam', args: ['deps', 'download'] }],
  update: ({ name }) => [{ command: 'gleam', args: ['update', name] }],
};
```

Gleam has no linter configuration, Dependabot ecosystem, or coverage tool, and no escape from its
type checker but FFI, so the example leaves out `linters`, `updateEcosystems`, `coverage`, and
`typeEscapes`. The built-in ecosystems in
[packages/plugins/ecosystems](../../packages/plugins/ecosystems) show those parts: a `coverage`
command's last step writes lcov or Cobertura into the `directory` it is given, outside the
repository.

- Repair `commands` never run the repository's own scripts: pass the package manager's flags that
  skip lifecycle scripts and hooks, and touch only the lockfile.
- A dependency reader's `upstream` gets `tools.fetch` (https, timed out and size-capped),
  `tools.compare` (the forge's compare), `tools.run`, and `tools.read` (a repository file at the
  pull request head); `publishedDiff`, `fetchedArchives`, `archiveDiff`, `untar`, `unzip`, and
  `treeDiff` from `@tolva/plugin` diff two published archives without running anything in them, and
  `sha256` with `checksumFinding` flags an archive whose digest is not the one its registry lists.
  Its `read` gets the changed lines and hunks and, when the host could read them, the whole file at
  the merge base (`base`) and the head (`head`). `blobUpdates` compares the entries a parser reads
  from both files (`keyedEntries`, `jsonEntries`, and `lineEntries` build parsers) and returns
  undefined without both, so a reader falls back to the hunks: `pairedUpdates` pairs removed and
  added lines by name, and `tableUpdates` and `keyedUpdates` name a changed version line by the
  entry key before it in the hunk, as lockfiles that list a package's name before its version need.
- A plugin that only adds a runtime is an ecosystem with one part:
  `ecosystems: [{ id: 'deno', runtimes: [denoRuntime] }]`.

## CI provider

A CI provider says whether a repository uses the CI (`detect`, which feeds `RepoFacts.ci`), which
pull request a run is for (`event`, for `--ci`), where its job summary goes (`summary`), the
workflow `tolva init` writes in its syntax (`workflow`), how to read the CI contract artifacts of a
commit (`artifacts`), and what to add to the repository's own configuration to publish them
(`artifactSetup`). Only `detect` is required. Contract:
[providers](../design/interfaces/providers.md#ciprovider), artifacts: [CI contract](../design/interfaces/ci-contract.md).

[examples/plugins/ci/index.ts](../../examples/plugins/ci/index.ts):

```ts
async function event(env: CiEnv) {
  if (env.CI !== 'woodpecker') return undefined;
  const pull = Number(env.CI_COMMIT_PULL_REQUEST);
  return env.CI_PIPELINE_EVENT === 'pull_request' && pull > 0 ? { pull } : {};
}

export const woodpecker: CiProvider = {
  id: 'woodpecker',
  detect: async (fs) =>
    (await fs.read(configPath)) !== undefined || (await fs.glob('.woodpecker/*.yml')).length > 0,
  event,
  artifactSetup, // { path: '.woodpecker.yml', snippet: '...' }, shown in init's pull request
};
```

`artifacts(context)` returns an `ArtifactSource` for `context.sha`. It gets the owner config's
`ci.<id>` section as `settings` and, for a CI the forge hosts, `context.forge` with authenticated
GETs of the forge API. Keep tokens inside the provider: never in errors, never handed to agents.

A `workflow` renders its jobs around the ecosystem recipe's steps, which are YAML lines with
`uses` setup actions and `run` commands. A CI without actions runs the `run` commands in an image of
the recipe's `runtime` (`{ name, setup }`, the setup commands standing for the actions), as the
CircleCI plugin does, and its `setup` lines tell the owner what to configure in the CI first.

## Forge

A forge provider parses origin URLs (`matches`), resolves who tolva acts as (`credential`, and
`personCredential` for answers a person posts), and opens the client every stage uses (`open`).
`cloneUrl` tells the daemon where to clone from, and `appSetup` registers tolva's app on forges that
have apps. Contract: [providers](../design/interfaces/providers.md#forgeprovider).

[examples/plugins/forge/index.ts](../../examples/plugins/forge/index.ts):

```ts
async function credential(_repo: RepoRef, sources: CredentialSources): Promise<Credential> {
  const settings = (sources.settings ?? {}) as { token?: string };
  const token = settings.token ?? sources.env.EXAMPLE_FORGE_TOKEN;
  if (!token) throw new Error(`set EXAMPLE_FORGE_TOKEN or forges.example-forge.token for ${host}`);
  const source = settings.token ? 'forges.example-forge.token' : 'EXAMPLE_FORGE_TOKEN';
  return { identity: { kind: 'user', source }, token: async () => token, description: source };
}

export const exampleForge: ForgeProvider = {
  id: 'example-forge',
  matches, // 'https://git.example.com/o/r.git' → { owner: 'o', name: 'r' }
  credential,
  open,
  cloneUrl: (slug) => `https://${host}/${slug}.git`,
  credentialEnvPrefixes: ['EXAMPLE_FORGE_'],
};
```

`sources.settings` is the owner config's `forges.<id>` section (`forges.example-forge:`), which the
provider checks itself. `credentialEnvPrefixes` names the variables its credentials come from
(`EXAMPLE_FORGE_`), so no agent environment carries them; a user identity's `author` is who commits
made with a person's token are authored by on this forge. And
`sources.run` and `sources.readFile` let the host run a credential helper or read a key file. The
`Forge` that `open` returns is normalized: mergeability is `clean`, `behind`, `conflict`,
`blocked`, or `unknown`; checks and statuses are one list of gates. `RepoRef`, `Credential`, `Forge`,
and the values it returns are published in `@tolva/plugin` as types, and `ForgeProvider` defaults
to them, so the compiler checks the whole interface: the example reads the default branch and lists
every other method in [client.ts](../../examples/plugins/forge/client.ts) as not implemented yet.

## Agent runner

An agent runner wraps a coding agent CLI. tolva builds every task from code
([agent contract](../design/interfaces/agent-contract.md)), sends the prompt and, for runners that
declare `capabilities.structuredOutput`, the reply's JSON Schema; the runner returns the agent's
final message, and tolva parses and validates the report and performs every write itself. Contract:
[providers](../design/interfaces/providers.md#agentrunner).

[examples/plugins/agent/index.ts](../../examples/plugins/agent/index.ts):

```ts
function exampleAgent(env: Record<string, string>): Agent {
  return {
    name: 'example-agent',
    run: async ({ cwd, prompt, timeoutMs, mode }) => {
      const args = ['--print', ...(mode === 'write' ? ['--allow-edits'] : []), prompt];
      return run('example-agent', args, { cwd, env, timeout: timeoutMs })
        .then(({ stdout }) => ({ agent: 'example-agent', ok: true, message: stdout }))
        .catch((error: Error) => ({
          agent: 'example-agent',
          ok: false,
          message: '',
          error: error.message,
        }));
    },
  };
}

export const exampleRunner: AgentRunner = {
  id: 'example-agent',
  command: 'example-agent', // must be on the PATH for the runner to be picked
  envPrefixes: ['EXAMPLE_AGENT_'], // its own login variables; forge credentials are always dropped
  create: exampleAgent,
};
```

`agents.order` in the owner config names runner ids. Pass `env` through to the process unchanged:
it is the allowlisted agent environment. `mode: 'read'` must not let the agent edit files.
`create` also receives `{ model }` when a work type's `recipes` settings name a model for a task
kind; pass it to the command, or ignore it if the agent has no model choice:

```yaml
# .tolva/config.yml on the default branch, or the owner config
recipes:
  feature-slice:
    agents:
      implement-plan: { agent: example-agent, model: large }
```

## External reviewer

An external reviewer is a review service whose verdict tolva reads as findings, so
`review.code: [tolva, acme-review]` combines it with tolva's own review. `read` returns `'waiting'`
until the service has reviewed the head. Contract:
[providers](../design/interfaces/providers.md#externalreviewer).

[examples/plugins/reviewer/index.ts](../../examples/plugins/reviewer/index.ts):

```ts
async function read(
  forge: ForgeView,
  pull: number,
  head: string,
): Promise<ReviewOutcome | 'waiting'> {
  const gate = (await forge.checks(head)).find((check) => check.name === 'Acme Review');
  if (!gate || gate.conclusion === 'pending') return 'waiting';
  if (gate.conclusion !== 'success')
    return { status: 'error', ...names, findings: [], error: 'Acme Review failed' };
  const open = (await forge.reviewComments(pull)).filter((c) => c.author === bot && !c.resolved);
  return { status: 'ran', ...names, findings: open.map(findingOf) };
}

export const acmeReview: ExternalReviewer = { id: 'acme-review', read };
```

The forge it gets is read-only. Refuting findings is not the reviewer's job: tolva refutes any
reviewer's findings when `review.refuteExternal` is set. `ForgeView`, `ReviewOutcome`, and
`ModelFinding` are published in `@tolva/plugin`, and `ExternalReviewer` defaults to them.

## Update bot

An update bot owns the pull requests of a dependency update service: they get the dependency origin,
its budget, and its land rules. `rebase` says how to ask the bot to rebase a conflicting pull
request (a comment, or an edit of the body), and `config` tells `repository/uncovered-ecosystem`
which update ecosystems its configuration watches and, with `add`, how to extend it. Contract:
[providers](../design/interfaces/providers.md#updatebot).

[examples/plugins/bot/index.ts](../../examples/plugins/bot/index.ts):

```ts
const config: UpdateBotConfig = {
  name: 'Depfu',
  covers: async (fs) => ((await fs.read(configPath)) === undefined ? undefined : 'all'),
};

export const depfu: UpdateBot = {
  id: 'depfu',
  owns: (pull) => pull.author === 'depfu[bot]',
  rebase: () => ({
    kind: 'comment',
    body: '@depfu rebase',
    reason: 'conflicts with its base; asked Depfu to rebase',
  }),
  config,
};
```

The bot posts nothing itself: tolva's writer posts the comment or edits the body it returns.

## Report format

A report format is one more file format a CI contract artifact may arrive in (`tolva-coverage`,
`tolva-tests`, `tolva-findings`, `tolva-sbom`). Each file of an artifact is parsed by the first
format whose `sniff` accepts it, into the artifact's normalized records (`FileCoverage`,
`TestCase`, `ToolFinding`, `SbomComponent`), so modules and Verify never see a format. `write` makes
the format the one the artifact's other formats convert into. Contract:
[providers](../design/interfaces/providers.md#reportformat).

[examples/plugins/report/index.ts](../../examples/plugins/report/index.ts) reads TAP as `tolva-tests`:

```ts
const result = /^(not )?ok\b\s*\d*\s*(?:-\s*)?([^#]*)(#\s*(?:skip|todo)\b)?/i;

function testCaseOf(line: string): TestCase[] {
  const [match, failed, name = '', directive] = result.exec(line.trim()) ?? [];
  if (!match || directive) return [];
  return [
    {
      name: name.trim(),
      classname: 'tap',
      file: undefined,
      seconds: 0,
      failed: failed !== undefined,
      retried: false,
    },
  ];
}

export const tap: ReportFormat<TestCase> = {
  id: 'tap',
  artifact: reportArtifacts.tests,
  sniff: (path, text) => path.endsWith('.tap') || text.startsWith('TAP version'),
  parse: (text) => text.split('\n').flatMap(testCaseOf),
};
```

`parse` may throw on a file it cannot read; the file then counts as no records.

## Notifier

A notifier is a channel that tells the owner when tolva stops for a person: a decision to make, an
escalation, a learned suppression to review, a spent budget. tolva decides what is new, when to send
(one message per item or a daily digest, outside quiet hours), and records each send; the notifier
formats one `Notification` and posts it, and throws when that failed. Contract:
[providers](../design/interfaces/providers.md#notifier).

[examples/plugins/notifier/index.ts](../../examples/plugins/notifier/index.ts):

```ts
function textOf({ title, items }: Notification): string {
  const lines = items.map((item) => `${item.repo} ${item.subject}: ${item.text}`);
  return [title, ...lines].join('\n');
}

async function send(notification: Notification, { config, fetch }: NotifierContext) {
  const url = channelSetting('acme-push', config, 'url');
  const response = await fetch(url, { method: 'POST', body: textOf(notification) });
  if (!response.ok) throw new Error(`acme-push answered ${response.status}`);
}

export const acmePush: Notifier = { id: 'acme-push', send };
```

The owner turns it on in the owner config only, from a plugin listed there; a repository cannot add
or configure channels. Everything but `notifier` and `name` is the channel's settings, handed to
`send` as `config`:

```yaml
# ~/.config/tolva/config.yml
plugins: [tolva-plugin-acme-push]
notifications:
  channels:
    - { notifier: acme-push, url: https://push.example/topic }
    - { notifier: webhook, url: https://hooks.example/tolva, secret: … }
    - { notifier: slack, url: https://hooks.slack.com/services/… }
  digest: daily
  quiet: { from: '22:00', to: '07:00' }
```

Keep settings out of errors: a webhook URL is often its secret. `postJson` from `@tolva/plugin`
posts JSON with a timeout and fails with the status only, and `channelSetting` names a missing
setting without its value; the daemon also masks every configured string in what it logs. The
built-in `webhook` signs its JSON body with HMAC-SHA256 in `X-Tolva-Signature: sha256=<hex>` when
the channel has a `secret`; a receiver recomputes it over the raw body.

## Event kind

An event kind adds a type to the [run log](../design/structure/run-log.md). Its id is
`<plugin>:<kind>`, so it never shadows one of tolva's kinds, and the run log appends an event of the
kind only after `payload.parse` accepts it. Contract:
[providers](../design/interfaces/providers.md#eventkindspec).

[examples/plugins/event/index.ts](../../examples/plugins/event/index.ts):

```ts
function parseScan(value: unknown): ScanPayload {
  const { files, missing } = (value ?? {}) as Partial<ScanPayload>;
  if (!Number.isInteger(files) || !Number.isInteger(missing))
    throw new Error('license-header:scan needs integer files and missing');
  return { files: files as number, missing: missing as number };
}

export const scanned: EventKindSpec = {
  id: 'license-header:scan',
  version: 1, // the payload's `v`
  payload: { parse: parseScan }, // a zod schema works as is
};
```

Registering a kind makes the daemon's run log accept and validate it. The plugin contract does not
hand plugins a way to record events yet, so today a kind serves events tolva's own commands record.

## Decision topic

A decision topic is a kind of [decision](../design/interfaces/decisions.md): a question only people
answer, with `/tolva <verb>` in a comment. A topic names the verbs (`options`), who may answer
(`writers`, or the `owners` in policy), and the `default` tolva applies after `afterDays` without an
answer (`wait` keeps it open). Its id is `<plugin>:<topic>`, in letters, digits, `.`, `_`, `@`, and
`-`, so it never shadows one of tolva's topics. Contract:
[providers](../design/interfaces/providers.md#topic).

[examples/plugins/topic/index.ts](../../examples/plugins/topic/index.ts):

```ts
export const releaseTopic: Topic = {
  id: 'release-train:release',
  options: [
    { verb: 'ship', summary: 'open the issue to tag the release from the default branch' },
    { verb: 'skip', summary: 'skip this train and ask again for the next one' },
    { verb: 'hold', stops: true, summary: 'stop every release until the hold is lifted' },
  ],
  answeredBy: 'owners',
  default: { verb: 'ship', afterDays: 3 },
};
```

An option with `stops` wins over every other answer, and `argument: 'optional'` takes the first word
after the verb as its argument. A registered topic is known everywhere tolva reads decisions:
`stage:decide` answers it, `repo:decisions` resolves its open decision issues and applies the
default when it is due, and the daemon wakes for its deadline.

A plugin asks decisions of its topic with an asker in `asks:`. `repo:decisions` measures the default
branch, asks tolva's own breach decisions, then calls each asker with the branch's files, the
check's indicators, and the recorded history. An asker returns plain decisions: the subject (with
the topic, the decision's identity), a `version` that answers are bound to, a title, the question,
and the facts behind it. tolva renders the issue (the options with their summaries, the default and
its deadline) and applies its usual rules: one open decision per subject, at most one new decision
issue per day, nothing asked again once answered on the same version, and an open decision the asker
stops returning is withdrawn. An asker may ask only its own plugin's topics or tolva's built-in
ones; the registry rejects any other. Contract: [providers](../design/interfaces/providers.md#asker).

When an option applies, by a writer's answer or by the default when it is due, `apply` receives it
(verb, argument, reason, who chose it, the version, and the decision issue) and returns what tolva
should write: a comment or labels on the decision issue, or a new issue opened once per `key`. tolva
performs them through its writer before it closes the issue. Return nothing, or leave `apply` out,
and the answer is only recorded, which the closing comment says.

```ts
export const releaseAsker: Asker = {
  id: 'release-train:unreleased',
  topic: releaseTopic.id,
  async ask({ fs }) {
    const entries = unreleased((await fs.read('CHANGELOG.md')) ?? '');
    if (entries.length === 0) return [];
    return [
      {
        subject: { kind: 'repository' },
        version: fingerprint(...entries),
        title: 'Release: ship the unreleased changes?',
        question: `CHANGELOG.md lists ${entries.length} unreleased changes. Ship them now?`,
        facts: entries,
      },
    ];
  },
  apply: ({ verb, version = '', by }) =>
    verb === 'ship'
      ? [{ kind: 'issue', key: version, title: 'Tag the release', body: shipBody(by) }]
      : undefined,
};
```

The subject counts across topics: while this decision is open on `repository`, no other decision is
asked on the repository, so prefer a narrower subject when one fits.

## Tool requirement

A module or provider that runs a local analysis tool declares it in `requires.tools` at an exact
version, and calls it through `context.tools`. tolva runs an installed executable whose version
output names the pin, or, when the owner set `tools.fetch: true`, fetches the pinned package
through `npx` or `uvx`; a `binary` tool is never fetched. The tool runs on a copy of the commit's
tree with the agent environment and a timeout, and its output is cached by tree. When it cannot
run, the module (or just that provider) is skipped with the reason, and `repo:doctor` names it.
Contract: [modules](../design/interfaces/modules.md#local-tools).

[examples/plugins/tool/index.ts](../../examples/plugins/tool/index.ts):

```ts
export const typosTool: ToolRequirement = {
  name: 'typos',
  version: '1.29.4',
  launcher: 'binary',
  releases: { registry: 'github', name: 'crate-ci/typos' }, // where newer versions are listed
  run: ['--format', 'json', '{root}'], // {root} is the checkout, {output} a directory for files
};

const typos: Provider<Typo[]> = {
  id: 'typos',
  requires: { tools: [typosTool] },
  async run({ tools }) {
    const { exitCode, stdout } = await tools.run(typosTool);
    if (exitCode !== 0 && exitCode !== 2) throw new Error(`typos exited with ${exitCode}`);
    return stdout
      .split('\n')
      .filter((line) => line.startsWith('{'))
      .map((line) => JSON.parse(line) as Typo & { type: string })
      .filter((entry) => entry.type === 'typo');
  },
};
```

The exit code is the provider's to judge, since scanners exit non-zero when they find something.
Checkout paths in the output are already relative to the repository root. A tool whose output
depends on external data, such as an advisory database, sets `cacheTtlMs`; a tool that runs the
repository's code (configuration files it loads) names a config key in `requires.optIn`, which the
repository sets to `true`. A `binary` tool names where its releases are published in `releases`,
so its pin can be checked for newer versions: `registry` is the id of a plugin's release registry
(`github`, `npm`, `pypi`, `crates` are built in); an `npx` or `uvx` tool defaults to its package in
the registry that declares its launcher.
A plugin adds a registry in `releaseRegistries`: an `id`, the `launcher` whose packages it lists if
any, and `latest(name, { fetch, env })`, which returns the latest stable version without a leading
`v` and throws when the lookup fails.
A `binary` tool that finds its project from the working directory sets `cwd: 'root'` to start in
the checkout rather than the output directory. `env` sets environment variables on every run, and `offlineEnv`
only when the owner has not allowed fetching, so the tool downloads nothing itself either. A tool that stands in for a CI report returns
nothing when `reportedInCi(reports, name)` says the `tolva-findings` SARIF already has it, and a
tool's own byte-range fix goes on the signal as `byteEdit`s that `byteEditsFix` applies.

A tool that reads suppressions from the repository declares that file on the module as an
`IgnoreFile`: its globs and a function listing each ignore as one stable line, scope included, and `optIn` when the tool reads it only in a mode the repository opts into.
`stage:verify` then reports a change that adds or widens one as `transition/ignores-added`
([ignore files](../design/interfaces/modules.md#ignore-files)); the same example lists the words
`_typos.toml` accepts:

```ts
const typosIgnores: IgnoreFile = {
  tool: 'typos',
  paths: ['_typos.toml', 'typos.toml'],
  entries: (content) =>
    tomlTables(content)
      .filter((table) => table.header.startsWith('default.extend-'))
      .flatMap((table) => [...table.values.keys()].map((word) => `${table.header}: ${word}`)),
};
```

## Recipe

A work type is a kind of work, a recipe is the steps that do it, and a task kind is the kind of
agent task an agent step names; a plugin registers them in `workTypes`, `recipes`, and `taskKinds`.
A recipe's steps are agent tasks, each naming a task kind, and deterministic steps, which are code.
A step may run only when earlier steps ended a given way (`when`), stops the recipe when it fails
unless it says `gate: false`, and may require evidence. A deterministic step reads the earlier steps
and probes the work's worktree through its context: the files changed against the base and test
runs at the base or the head. Each work type has exactly one recipe; ids are namespaced like topics
by convention. Contract: [recipe contract](../design/interfaces/recipes.md#contract); model:
[work](../design/work/README.md).

[examples/plugins/recipe/index.ts](../../examples/plugins/recipe/index.ts):

```ts
export const docsRecipe: Recipe = {
  id: 'docs-only:docs-fix',
  summary: 'Edit the documentation, then require that nothing else changed',
  workTypes: [docsFix.id],
  steps: [
    { id: 'edit', type: 'agent', summary: 'Edit the docs', taskKind: 'implement-plan' },
    {
      id: 'docs-only',
      type: 'deterministic',
      summary: 'Only Markdown files changed',
      run: docsOnly,
    },
  ],
};
```

A work type may carry `guidance`, the work-type layer of every task's system prompt, and `rules`:
pure predicates over the work's facts (origin, Improve rule, dependency jump, labels, and the kinds
of the files it names or changes) that classify a work as that type. The highest-priority matching
rule wins; rules of one priority that name different types leave the choice to a bounded judgment
call ([classification](../design/work/classification.md)).

```ts
export const docsFix: WorkType = {
  id: 'docs-only:docs-fix',
  summary: 'A change to documentation alone',
  guidance: 'Change only documentation files; leave the code as it is.',
  rules: [
    {
      id: 'docs-only:docs-files',
      summary: 'Every file the work names or changes is documentation',
      matches: (work) => work.files.length > 0 && work.files.every((file) => file.kind === 'docs'),
    },
  ],
};
```

### Which stages run recipes

The stage that runs a recipe binds each agent step to the task it builds for that task kind. The
runner runs only the edit task kinds of the [agent contract](../design/interfaces/agent-contract.md),
so a task kind a plugin registers is a name `recipes` settings may use (`repo:doctor` warns about
one no plugin registers), not a step a stage can run.

| Stage                     | Work types it runs                                                       | Task kinds it binds               | Recipe                                                         |
| ------------------------- | ------------------------------------------------------------------------ | --------------------------------- | -------------------------------------------------------------- |
| `stage:build --implement` | the type a planned issue is classified as                                | `implement-plan`, `reproduce-bug` | the type's recipe; built in: `implement`, `bugfix`, `refactor` |
| `stage:improve`           | `signal-fix`, for a rule with only `fixable: agent` signals              | `fix-signals`                     | always the built-in `improve-fix`                              |
| `stage:verify`, `review`  | none: the pull request is classified only to pick its work type settings | none                              | no steps run                                                   |

- **Build** passes over a work type whose recipe names any other agent task kind, so a plugin recipe
  made of `implement-plan` and `reproduce-bug` steps and deterministic steps, like the example
  above, runs there once a planned issue is classified as its type.
- **Improve** reads the `signal-fix` type's settings (agent, guidance, attempts, budget) but always
  runs its own recipe.
- **Verify and Review** classify a pull request among the registered work types that have a
  recipe; the type's settings pick the agent, guidance, and budget of `judge-case`, `review`,
  `dependency-review`, and `refute`. The built-in `dependency-update` recipe, whose one step names
  `dependency-review`, exists so `recipes.dependency-update` reaches the dependency review of an
  update bot's pull request; no stage runs it as steps.

## Producer

A producer measures one thing and outputs one standard artifact into the measurement bundle
`tolva measure` writes ([CI contract](../design/interfaces/ci-contract.md#producers)). Its `side`
says where it runs:

- `repository`: in the project's environment. `reports` names where its steps leave the report in
  the checkout, `steps` gives the CI steps that write it, and `local` the commands that write it on
  a machine with the project's toolchain. `tolva measure` collects the report; it never runs
  repository code.
- `tolva`: inside tolva. `tools` names the pinned [tools](#tool-requirement) it needs and `run`
  runs them through the tool runner it gets in its context, returning its artifact's files. A
  tool a check module requires needs no producer of its own: tolva derives one per tool.

```ts
export const tapTests: Producer = {
  id: 'tap-tests',
  summary: 'Test results from node --test as TAP',
  side: 'repository',
  artifact: { name: reportArtifacts.tests, format: 'TAP' },
  reports: async ({ facts }) => (facts.languages.includes('javascript') ? [tapReport] : []),
  steps: async () => [
    '      - name: Test with TAP output',
    `        run: mkdir -p reports && node --test --test-reporter=tap > ${tapReport}`,
  ],
};
```

The manifest records every producer as `ran` or `skipped` with the reason, so a missing report
shows up instead of silently disabling the rules that read it
([examples/plugins/report](../../examples/plugins/report/index.ts), beside the TAP format it
writes).

## Testing

Rules are pure, so a rule is tested with fixture data alone: hand `detect` a map of provider
outputs, or run the module over in-memory files with the doubles of `@tolva/plugin/testing`.
`pluginIssues(value)` from `@tolva/plugin` returns the shape problems tolva reports when it loads a
plugin, empty for a valid one.

```ts
import { memoryFs, noFacts, signalsOf } from '@tolva/plugin/testing';
import { finalNewline } from './index.ts';

const files = { 'a.md': '# a\n', 'b.md': '# b' };
const signals = await signalsOf(finalNewline, files, { config: {} });
const [rule] = finalNewline.rules;
const steps = await rule?.fix?.(signals[0]!, { fs: memoryFs(files), facts: noFacts });
```

`signalsOf` runs a module's providers and the rules whose outputs are present, as tolva does once
the module's requirements are met, with `facts`, `ecosystems`, `tools`, or `reports` in its third
argument when the module reads them; `memoryFs` is a `FileSystem` of in-memory files, `toolsOf` and
`reportsOf` stand in for tool runs and parsed CI reports, `recordedTools` answers a dependency
reader's upstream fetches from recorded responses, and `zipOf`, `tarOf`, and `tarGzOf` build
archives. The cli's
[examples test](../../packages/cli/src/runtime/examples.test.ts) loads every example here through
the real loader and registers it next to the built-ins.

## Versioning and compatibility

`@tolva/plugin` is released in lockstep with `@tolva/cli`, with one version number. A plugin depends
on it for types and helpers and declares the range it was built against
(`"@tolva/plugin": "~0.3.0"` while tolva is 0.x, `"^1.2.0"` from 1.0); tolva checks a loaded
plugin's shape at run time, not its declared range.

From 1.0, a breaking change of the contract needs a major version; before 1.0 it needs a minor
version, and a patch release is never breaking. Breaking means a plugin that compiled and worked
against the previous release can fail to compile or behave differently:

| Change                                                                                                       | Breaking |
| ------------------------------------------------------------------------------------------------------------ | -------- |
| Removing or renaming an export, a category of `Plugin`, or a member of a contract                            | yes      |
| A new required member in a contract plugins implement (`Rule`, `Ecosystem`, `ForgeProvider`, ...)            | yes      |
| Narrowing what a plugin may return or declare (a severity, a fixable value, `Marker.fact`, a launcher)       | yes      |
| Removing a field, or narrowing its type, in what tolva passes plugins (`ProviderContext`, `RuleInput`, ...)  | yes      |
| tolva no longer reading an optional member it read before, or reading it with a different meaning            | yes      |
| A helper's result changing for the same input (`fingerprint`, `signalOf`, `sourceFiles`, `pairedUpdates`)    | yes      |
| Renaming a CI contract artifact or changing its normalized record (`FileCoverage`, `TestCase`, ...)          | yes      |
| A new optional member in a contract, or a new category of `Plugin`                                           | no       |
| A new field in what tolva passes plugins                                                                     | no       |
| A new value in a union tolva passes plugins (a gate state, a task kind); plugins treat unknown values safely | no       |
| New exports and helpers                                                                                      | no       |

A breaking change is named in the changelog with what plugins change. A fingerprint change also
changes the identity of every signal a plugin's rules produce, so tolva's own built-ins follow the
same rule.
