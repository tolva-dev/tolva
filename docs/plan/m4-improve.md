# M4 Improve

Turn signals into behavior-preserving pull requests without anyone choosing the work.

## Tasks

### Pipeline

- [ ] Dedupe against open pull requests and tasks by fingerprint
- [ ] Suppression store for fingerprints closed unmerged, with cool-down
- [ ] Selection: repository WIP limit, per-module budgets, grouping, priority
      ([improve](../design/stages/improve/README.md))
- [x] Deterministic fixes through each rule's `fix`, composed on an overlay so several fixes to one
      file apply in order
- [ ] Agent fixes from narrow briefs for `fixable: agent` signals
- [ ] Self-check by re-running the rule; behavior guard
- [ ] Pull request body with module, rule, fingerprints, values before and after, commands
- [ ] Selection by indicator pressure: closeness to a breach weighted by the purpose
- [x] `tolva fix [fingerprint..]`: apply deterministic fixes in the working tree and check the
      signals are gone
- [ ] `tolva improve`

### Modules

- [x] Fixes for the M1 modules: pin actions to the SHA of their tag, rewrite disabled workflow
      commands, replace retired runners, add missing ecosystems to the Dependabot config
- [ ] Slots for further modules in the catalog's adoption order (choice deferred)

### Learning

- [ ] Compile closed Improve pull requests into suppressions or module settings, proposed as
      pull requests to `.tolva/` ([learning.md](../design/model/learning.md))

### Loop

- [ ] Detect loop in the daemon: scheduled per repository and after merges, then `improve` while
      below the WIP limit

## Exit criteria

- Improve pull requests on two repositories are merged by Land under policy, with a merge rate and
  revert rate recorded per module.
- Closing an Improve pull request stops the same fingerprint from coming back within the cool-down.
- No Improve pull request changes behavior according to Verify.

## Out of scope

Runtime differential testing as a guard (M5); until then the guard is static.
