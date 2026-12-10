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
- **Binaries on top.** `@tolva/cli` imports `@tolva/ci`, which imports `@tolva/runtime`, which
  imports `core`, `forge`, `agents`, and the built-in plugins; nothing imports upward, so the CI
  binary never loads the daemon, the web UI, or the stages that edit code. Lint enforces it.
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
│  ├─ signals/        signal, check, report, fingerprint, diff, fix, producers, the bundle manifest
│  ├─ facts/          repository facts and their detection
│  ├─ workspace/      packages below the root: their config, resolution, membership, change scope
│  ├─ judgment/       findings, verdicts, verify, transition and budget, selection, land policy
│  ├─ decisions/      commands, decisions, topics, overrides
│  ├─ events/         the run log event envelope, payload schemas per kind, subjects
│  ├─ flow/           reconcile, task, change, envelope, policy, work items and their order
│  ├─ outbound/       markers, outbound text, steering, ledger
│  ├─ writes/         the Write type, rendering, staleness, outcomes, and the write event
│  ├─ limits/         model budgets, write rate limits, and the counters both read from the run log
│  ├─ notifications/  what to tell the owner from the run log, the digest, and quiet hours
│  ├─ trust/          pull request outcomes and reverts, and the rates trust levels read
│  ├─ release/        the release policy, the trigger, the next version, and the notes
│  ├─ usage/          model usage per agent call from the run log, summed by day, repository, stage, recipe, subject, model
│  └─ agents/         agent-contract schemas: tasks, results, reports
├─ forge/             the Forge abstraction and normalized state (mergeability, gates)
├─ agents/            the agent-contract runtime: tasks, reports, typed output, process, env
├─ runtime/           what both binaries run on: the CLI contract, configuration, git, the forge,
│  │                  tools, bundles, the plugin registry; imports neither binary (lint enforces it)
│  ├─ cli/            command contract, argument dispatch, output, help, errors, the process start
│  ├─ builtins/       the default plugin set: the only place outside plugins/ that imports a plugin
│  ├─ config/         configuration, the base-branch policy, the purpose file, guidance, intents
│  ├─ git/            git, commits, worktrees, file systems
│  ├─ forge/          the origin forge, credentials, artifacts
│  ├─ plugin-revision/  a repository plugin as it is at one revision, for loading it from there
│  ├─ stage/          holds, overrides, answers, judgment events, the release branch, the reconcile pass
│  ├─ dependencies/   the dependency update readers and the file contents they read
│  ├─ issues/         report issues and their plan
│  ├─ writer/         the writer: the only holder of forge writes, and the read-only view
│  ├─ edits/          edit-mode agent calls: changed files, intents, notes, outcomes, events
│  ├─ limits/         the budgets of agent tasks and of one work, from the config and run log
│  ├─ recipes/        the recipe runner: steps in order, agent bindings, gates, probes, settings, attempts
│  ├─ rank/           the bounded `rank` call the scheduler's uses share
│  ├─ tools/          local tools: resolving (prebuilt npm packages, PATH, WASI), running, caching
│  ├─ measure/        measurement bundles: recording tool runs, reading a bundle back as a tool source
│  ├─ notify/         the owner's notification channels and the daemon's notify step
│  ├─ history/        the history branch and the run log
│  ├─ storage/        the managed temp root, the stores' disk budgets, pruning, and disk use
│  ├─ locks/          lock files with pid and start-time reclaim, subject locks, keyed mutexes
│  └─ report/         markdown helpers for comments and reports
├─ ci/                @tolva/ci, the `tolva-ci` binary: only the commands a CI job runs
│  ├─ main.ts         the entry point
│  ├─ registry.ts     the CI commands, which @tolva/cli lists too
│  ├─ commands/       quality/check, quality/measure, quality/record, quality/sbom, stage/verify
│  ├─ bundle.ts       the esbuild bundle both binaries are built with
│  └─ budget.ts       the bundle's size and startup budget, checked in CI
├─ cli/               @tolva/cli, the `tolva` binary: every command
│  ├─ main.ts         the entry point
│  ├─ registry.ts     the command list, the CI commands taken from @tolva/ci
│  ├─ commands/<namespace>/<command>/   repo/, purpose/, feature/, quality/, stage/, operate/
│  └─ prompts/        tests that every task kind's prompt keeps untrusted text apart
└─ plugins/           every concrete thing, each a normal plugin
   ├─ forge/github/
   ├─ ci/github-actions/   ci/circleci/
   ├─ agents/claude/       agents/codex/
   ├─ reviewers/coderabbit/  reviewers/copilot/  reviewers/greptile/
   ├─ bots/dependabot/     bots/renovate/
   ├─ ecosystems/javascript/  python/  go/  rust/  jvm/  dotnet/  php/  ruby/  docker/
   │             shell/  swift/  dart/  elixir/  cpp/
   ├─ reports/lcov/  cobertura/  junit/  sarif/  cyclonedx/
   ├─ notifiers/webhook/   notifiers/slack/   notifiers/email/   notifiers/desktop/
   ├─ recipes/builtin/     work types, task kinds, and the built-in recipes
   └─ checks/<concern>/    language-neutral modules: repository, docs, secrets, …
crates/tolva-metrics/          the metrics engine in Rust: one table per language (src/languages/)
actions/                       the measure, verify, and record composite actions (action.yml at the root: the gate)
examples/plugins/<category>/   one example plugin per category, typechecked against @tolva/plugin
deploy/systemd/                the user unit that runs the daemon
deploy/container/              the image's entrypoint, tool scripts, and pinned tools (Dockerfile at the root)
site/                          the user docs site (Astro Starlight), published to GitHub Pages
├─ scripts/                    the reference generator: commands, config keys, rules, events, verbs
│  └─ brand/                   copies the icons and social preview from docs/assets/brand into public/
└─ src/content/docs/           getting-started/, concepts/, guides/, reference/ (generated)
```

An ecosystem plugin holds everything one language brings: facts markers, runtime support data,
lockfile parsers, linter configurations, CI steps (`ciRecipes`), dependency-update readers, comment
markers, and the providers and rules it adds to check modules (knip to `unused`, ruff to `lint`); `docker` also carries the
`container` module. Adding a language is adding one folder; removing one is deleting it. A CI plugin likewise holds what one CI
service brings: detection, the run's event and job summary, the workflow `tolva init` writes, and the
modules that check its configuration.

## Documents

```
docs/
├─ support.md          what works, the status of each part, and the CI artifacts per ecosystem
├─ guides/             how to set up the forge app and write plugins
└─ design/
   ├─ README.md        principles and this map
   ├─ overview/        concepts, prior art, open questions
   ├─ model/           what a repository should be: purpose → features → quality → learning
   ├─ work/            what a unit of work is: work → type → recipe → task → attempt
   ├─ stages/          what tolva does: stage → feature → detail
   ├─ structure/       how it is built: architecture → parts
   └─ interfaces/      what others implement or call: contract → examples
```

An interface document gives its contract, then examples; a stage document goes from the stage to its
features to their details. Concrete platforms and tools appear only as examples under an interface
or in [support](../../support.md), never as the subject of a branch.
