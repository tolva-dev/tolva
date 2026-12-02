# Layout

The documents and the source share one shape: a tree with the abstract at the top and the concrete
at the leaves. Reading down a branch goes from what tolva means to how one platform, language, or
tool does it; nothing near the root names a vendor.

## Rules

- **Abstract up, concrete down.** A folder holds contracts and logic that are true for every
  platform; whatever names GitHub, Claude, npm, or a language sits in a leaf below it.
- **Concrete things are plugins.** Platforms, CI providers, coding agents, external reviewers,
  update bots, ecosystems, report formats, and language-neutral checks are each a plugin, built-in
  ones included ([providers](../interfaces/providers.md)). The CLI loads a default set through the
  same loader as user plugins.
- **Dependencies point up.** Code imports from its parents and from contracts, never from a sibling
  plugin or from a leaf; nothing outside `packages/plugins/` imports a plugin. Lint enforces it.
- **Vendor strings stay in their plugin.** `dirty`, `dependabot[bot]`, or `GITHUB_STEP_SUMMARY`
  outside a plugin is a bug: values are normalized at the plugin boundary.
- **One concern per folder.** A folder that mixes two levels (a contract and its implementation)
  is split.

## Source

```
packages/
├─ plugin/            the public plugin contract: Plugin and one contract per category
├─ core/              contracts and pure logic, no I/O
│  ├─ contracts/      re-exports of the plugin contract, the schema registry, test doubles
│  ├─ model/          purpose, features and evidence, aspects, indicators, history, status
│  ├─ signals/        signal, check, report, fingerprint, diff, fix
│  ├─ facts/          repository facts and their detection
│  ├─ judgment/       findings, verdicts, verify, transition and budget, selection, land policy
│  ├─ decisions/      commands, decisions, topics, overrides
│  ├─ events/         the run log event envelope, payload schemas per kind, subjects
│  ├─ flow/           reconcile, task, change, envelope, policy, work items and their order
│  ├─ outbound/       markers, outbound text, steering, ledger
│  ├─ writes/         the Write type, rendering, staleness, outcomes, and the write event
│  ├─ limits/         model budgets, write rate limits, and the counters both read from the run log
│  ├─ notifications/  what to tell the owner from the run log, the digest, and quiet hours
│  ├─ trust/          pull request outcomes and reverts, and the rates trust levels read
│  └─ agents/         agent-contract schemas: tasks, results, reports
├─ forge/             the Forge abstraction and normalized state (mergeability, gates)
├─ agents/            the agent-contract runtime: tasks, reports, typed output, process, env
├─ cli/
│  ├─ main.ts         the entry point
│  ├─ registry.ts     the command list
│  ├─ commands/<namespace>/<command>/   repo/, purpose/, feature/, quality/, stage/, operate/
│  └─ runtime/        the plugin registry, its loader and built-ins, agent selection
│     ├─ cli/         command contract, argument dispatch, output, help, errors
│     ├─ config/      configuration, the base-branch policy, the purpose file
│     ├─ git/         git, commits, worktrees, file systems
│     ├─ forge/       the origin forge, credentials, artifacts
│     ├─ stage/       holds, overrides, and the reconcile pass the stage commands share
│     ├─ issues/      report issues and their plan
│     ├─ writer/      the writer: the only holder of forge writes, and the read-only view
│     ├─ limits/      the budget helper commands build agent tasks with, from the config and run log
│     ├─ recipes/     the recipe runner: steps in order, agent bindings, gates, probes, settings, attempts
│     ├─ notify/      the owner's notification channels and the daemon's notify step
│     ├─ history/     the history branch and the run log
│     └─ report/      markdown helpers for comments and reports
└─ plugins/           every concrete thing, each a normal plugin
   ├─ forge/github/
   ├─ ci/github-actions/   ci/circleci/
   ├─ agents/claude/       agents/codex/
   ├─ reviewers/coderabbit/  reviewers/copilot/  reviewers/greptile/
   ├─ bots/dependabot/     bots/renovate/
   ├─ ecosystems/javascript/  python/  go/  rust/  jvm/  dotnet/  php/  ruby/  docker/
   │             shell/  swift/  dart/  elixir/  cpp/
   ├─ reports/lcov/  cobertura/  junit/  sarif/  cyclonedx/
   ├─ notifiers/webhook/   notifiers/slack/
   ├─ recipes/builtin/     work types, task kinds, and the built-in recipes
   └─ checks/<concern>/    language-neutral modules: repository, docs, secrets, …
examples/plugins/<category>/   one example plugin per category, typechecked against @tolva/plugin
```

An ecosystem plugin holds everything one language brings: facts markers, runtime support data,
lockfile parsers, linter configurations, CI recipe steps, dependency-update readers, comment
markers, and the providers it feeds to check modules (knip to `unused`); `docker` also carries the
`container` module. Adding a
language is adding one folder; removing one is deleting it. A CI plugin likewise holds what one CI
service brings: detection, the run's event and job summary, the workflow `tolva init` writes, and the
modules that check its configuration.

## Documents

```
docs/design/
├─ README.md       principles and this map
├─ overview/       concepts, prior art, open questions
├─ model/          what a repository should be: purpose → features → quality → learning
├─ work/           what a unit of work is: work → type → recipe → task → attempt
├─ stages/         what tolva does: stage → feature → detail
├─ structure/      how it is built: architecture → parts
└─ interfaces/     what others implement or call: contract → examples
```

An interface document gives its contract, then examples; a stage document goes from the stage to its
features to their details. Concrete platforms and tools appear only as examples under an interface
or in [support](../../support.md), never as the subject of a branch.

## Migration

The source moves in small pull requests that only rename and fix imports, then plugins are
extracted one category at a time, smallest first: agents, reviewers, update bots, ecosystems,
reports, CI, forge, then checks. The order and progress are tracked in the restructure issue (#181).
The agent runners are extracted to `packages/plugins/agents/`, and GitHub to
`packages/plugins/forge/github/`.
The fourteen ecosystems live in `packages/plugins/ecosystems/`; what still names a language outside
them is listed under [Ecosystem](../interfaces/providers.md#ecosystem). The built-in modules are one
plugin each in `packages/plugins/checks/`; their shared helpers are in `@tolva/plugin` and their
test doubles in `@tolva/plugin/testing` and `@tolva/core/testing`, so no check plugin imports another.
The host types plugins implement (`Forge`, `Agent`, `ReviewOutcome`, `Topic`) are defined in
`@tolva/plugin`, types only, and the private packages import them from there.
The cli groups its commands by namespace, one folder per command, and its runtime by concern.
Work types, task kinds, and [recipes](../work/README.md) are a plugin category like any other: the
built-in ones are `packages/plugins/recipes/builtin/`, and the runner in `cli/src/runtime/recipes/`
finds them through the registry.
