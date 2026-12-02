---
title: Dependency updates
description: Have tolva review Dependabot and Renovate pull requests against your usage and land the safe ones.
sidebar:
  order: 4
---

tolva does not open dependency updates itself. Dependabot and Renovate keep doing that, and tolva
verifies, reviews, repairs, and lands their pull requests like any other, with origin `dependency`.

## What happens to an update

1. **Verify** (the gate in CI) runs as for every pull request. Smoke checks run for every update,
   and differential checks for majors ([runtime verification](runtime-verification.md)).
2. **Dependency review** (`stage:review` on your machine) replaces the code review. tolva finds the
   updated packages in the manifest, lockfile, Dockerfile, compose, and workflow diffs, gathers the
   diff between the published versions, new install-time code and dependencies, and the places your
   repository uses them, and asks the agent whether the update breaks that usage or adds anything
   suspicious.
3. **Revise** asks the bot to rebase a conflicting update (`@dependabot rebase`, or Renovate's rebase
   checkbox), once per head. tolva never pushes to a bot's branch.
4. **Land** merges it when a land rule allows it, then brings the next update onto the new base
   and verifies it again. Merges are serial, so back-to-back merges never corrupt a lockfile.

Registries covered: npm, PyPI, crates.io, Go modules, RubyGems, Packagist, NuGet, Maven Central,
Docker base and compose images, and GitHub Actions.

New install hooks, `.pth` files, build scripts, native extensions, Composer plugins, MSBuild targets,
analyzers, and annotation processors are findings without refutation: someone should look.

## Land them

```yaml
# .tolva/config.yml
land:
  - match: { origin: dependency, update: [patch, minor] }
    action: merge
```

`update` is read from the pull request title (`from 1.2.3 to 1.3.0`): `major`, `minor`, `patch`,
or `unknown`. Majors then wait for you; add a rule for them when the record allows it.

Start without a merge rule, read a few dependency reviews, and look at `tolva operate:rates` (merge,
revert, and override rates for the `dependency` origin) before you widen it.

## Tune the review

The dependency review is the `dependency-update` work type's judgment, so its agent, guidance, and
budget are set under `recipes.dependency-update`:

```yaml
# .tolva/config.yml
recipes:
  dependency-update:
    guidance: .tolva/recipes/dependency-update.md
    agents:
      dependency-review: { agent: claude }
    budget: { costUsd: 1 }
```

See [agents, models, and budgets](agents-and-budgets.md).

## Defaults that apply to updates

- The diff budget does not apply to `dependency` changes.
- A smoke check failing on the head blocks when it passed on the base.
- A differential check whose output changed needs a decision.
- A pull request that adds or widens an ignore entry (such as an advisory in `osv-scanner.toml`)
  needs a decision.
