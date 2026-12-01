# M4 Improve

Turn signals into behavior-preserving pull requests without anyone choosing the work.

## Tasks

### Pipeline

- [x] Dedupe against open improvement pull requests by rule branch
- [x] Suppression of rules whose improvement was closed unmerged, with cool-down
- [x] Selection: repository WIP limit, per-module budgets (`improve.budgets`), grouping per rule,
      and priority
      ([improve](../design/stages/improve/README.md))
- [x] Deterministic fixes through each rule's `fix`, composed on an overlay so several fixes to one
      file apply in order
- [x] Agent fixes from narrow briefs (`Rule.brief`) for `fixable: agent` signals; coverage
      signals need CI artifacts to re-check and stay out until then
- [x] Self-check by re-running the rule; behavior guard
- [x] Pull request body with module, rule, fingerprints, values before and after, commands
- [x] Selection by indicator pressure: closeness to a breach weighted by the purpose
- [x] `tolva fix [fingerprint..]`: apply deterministic fixes in the working tree and check the
      signals are gone
- [x] `tolva improve`

### Modules

- [x] Fixes for the M1 modules: pin actions to the SHA of their tag, rewrite disabled workflow
      commands, replace retired runners, add missing ecosystems to the Dependabot config
- [ ] Further modules in the order of [modules-and-tools.md](modules-and-tools.md)

### Learning

- [x] Compile closed Improve pull requests into suppressions or module settings, proposed as
      pull requests to `.tolva/` ([learning.md](../design/model/learning.md))

### Loop

- [x] Detect loop in the daemon: `--loops improve` runs `stage:improve` once per repository each
      pass, after the pull request loops, below the WIP limit

## Exit criteria

- Improve pull requests on two repositories are merged by Land under policy, with a merge rate and
  revert rate recorded per module.
- Closing an Improve pull request stops the same fingerprint from coming back within the cool-down.
- No Improve pull request changes behavior according to Verify.

## Out of scope

Runtime differential testing as a guard (M5): the base branch's differential checks run before the
pull request opens ([runtime](../design/stages/verify/runtime.md#improves-behavior-guard)).
