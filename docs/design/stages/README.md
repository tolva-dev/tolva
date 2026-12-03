# Stages

A stage is a trigger, the [work](../work/README.md) it runs, the judgment tasks it calls, and the
gates its output must pass. Producing, judging, and merging are separate stages so that whoever
writes a change never grades it, and so that verification, the real bottleneck once agents write
code, gets a stage of its own.

| Stage                        | Trigger                                                            | Work: type → recipe                                                          | Judgment tasks                                                                               | Gates                                                                        |
| ---------------------------- | ------------------------------------------------------------------ | ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| [Build](build/README.md)     | An idea issue due a round; an approved spec; a ready planned issue | `feature-slice` → `implement`, `bug-fix` → `bugfix`, `refactor` → `refactor` | `triage-idea` (before Build), `build-round`, `plan-spec`, `classify-work`                    | The `spec` decision, plan checks, recipe gates, diff budget, `build.wip`     |
| [Improve](improve/README.md) | Signals on the default branch                                      | `signal-fix`: the rule's deterministic fix, or `improve-fix`                 | `rank` (when enabled)                                                                        | Rule re-run, test weakening, behavior guard, WIP, module budgets, cool-down  |
| [Verify](verify/README.md)   | A pull request head                                                | None: the pull request is classified for its settings only                   | `review`, `dependency-review`, `refute` (alone or as a panel), `judge-case`, `classify-work` | [Verdict](../interfaces/verdicts.md) rules                                   |
| [Revise](revise.md)          | A pull request with failing checks or a conflict                   | No work type: `repair-tests` and `resolve-conflicts` edits                   | —                                                                                            | Tests, test weakening, push policy, `revise.attempts`                        |
| [Land](land.md)              | A verified head                                                    | None                                                                         | None                                                                                         | Verdicts on the exact head, mergeability, land rules, merge train            |
| [Release](release.md)        | Merged changes past a `release:` threshold; a merged candidate     | `release` → `release`                                                        | `draft-release-notes`                                                                        | Default branch green, strict Verify against the last tag, `release` decision |

Verify is two commands: `stage:verify`, the deterministic gate that runs in CI, and `stage:review`,
the model layer that runs locally. Each other stage is one command (`stage:build`, `stage:improve`,
`stage:revise`, `stage:land`, `stage:release`); the daemon proposes them as [work items](../structure/scheduler.md)
and Verify's gate runs in the repository's CI.

## Flow

```
     idea              signal
      │                  │
   ┌──▼───┐          ┌───▼────┐
   │Build │          │Improve │
   └──┬───┘          └───┬────┘
      │ pull request     │ pull request
      └────────┬─────────┘
               │◄──────── update bots, people
           ┌───▼────┐  fail: back to the producer, or Revise
           │ Verify │──────────────►
           └───┬────┘
               │ pass on head X
           ┌───▼────┐  base update creates head Y ──► Verify again
           │  Land  │──► merged / needs-human
           └────────┘
```

|                   | Build                                       | Improve                           | Verify                                  | Land                             |
| ----------------- | ------------------------------------------- | --------------------------------- | --------------------------------------- | -------------------------------- |
| Starts from       | An idea, checked against the purpose        | A signal from a rule or indicator | A pull request head                     | A verified head                  |
| Produces          | Feature changes, then pull requests         | A pull request                    | Verdicts and a report                   | A merge, or an escalation        |
| Writes code       | Yes                                         | Yes                               | Never                                   | Only to update the base          |
| Who decides       | The owner, through discussion               | Policy and rules                  | Checks, then policy                     | Policy                           |
| Done is proven by | Approved spec, then its acceptance criteria | The rule no longer fires          | All required verdicts on the exact head | Merged head equals verified head |
| Cadence           | Conversational, many rounds                 | Scheduled detection, WIP-limited  | On every new head                       | Continuous reconcile             |
| Concurrency       | Parallel                                    | Parallel within WIP limit         | Parallel                                | Serial per repository            |

Pull requests from update bots and people enter at Verify. [Release](release.md) starts after Land:
merged changes become a release candidate, a pull request that goes through Verify and Land like
any other, and once merged, a tag and a forge release.

## Boundaries

- **Improve never changes behavior.** If its change alters an existing test expectation, a public
  API, or a user-visible output, the change is rejected as Improve and filed as a Build idea.
- **Build never implements without an approved spec.** tolva may propose ideas and drive the
  discussion, but only the owner approves what gets built.
- **Verify never writes code.** It judges and explains; fixes come from the stage that produced the
  change, or from Revise.
- **Land never judges.** It merges only heads that Verify passed, and sends any new head back.
- **Verify and Land ignore origin except through policy.** Origin selects the policy entry, and
  Verify uses the spec or signal behind a change as extra evidence when one exists.

## Flow control

Verify throughput, and the owner attention it cannot replace, bounds the whole system. Improve opens
new pull requests only while the repository's open Improve changes are below its WIP limit, and
Build only while its open implementation pull requests are below `build.wip`.
