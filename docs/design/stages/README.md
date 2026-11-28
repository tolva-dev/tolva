# Stages

tolva has two producing flows that share one verification gate and one exit:

- **Build → Verify → Land**: an idea becomes a spec through discussion, then pull requests.
- **Improve → Verify → Land**: a signal becomes a behavior-preserving pull request.

Pull requests from Dependabot, Renovate, and people enter at Verify. Producing, judging, and
merging are separate stages so that whoever writes a change never grades it, and so that
verification, the real bottleneck once agents write code, gets a stage of its own.

|                   | Build                                       | Improve                           | Verify                                  | Land                             |
| ----------------- | ------------------------------------------- | --------------------------------- | --------------------------------------- | -------------------------------- |
| Starts from       | An idea, checked against the purpose        | A signal from a rule or indicator | A pull request head                     | A verified head                  |
| Produces          | Feature changes, then pull requests         | A pull request                    | Verdicts and a report                   | A merge, or an escalation        |
| Writes code       | Yes                                         | Yes                               | Never                                   | Only to update the base          |
| Who decides       | The owner, through discussion               | Policy and rules                  | Checks, then policy                     | Policy                           |
| Done is proven by | Approved spec, then its acceptance criteria | The rule no longer fires          | All required verdicts on the exact head | Merged head equals verified head |
| Cadence           | Conversational, many rounds                 | Scheduled detection, WIP-limited  | On every new head                       | Continuous reconcile             |
| Concurrency       | Parallel                                    | Parallel within WIP limit         | Parallel                                | Serial per repository            |

```
     idea              signal
      │                  │
   ┌──▼───┐          ┌───▼────┐
   │Build │          │Improve │
   └──┬───┘          └───┬────┘
      │ pull request     │ pull request
      └────────┬─────────┘
               │◄──────── Dependabot, Renovate, people
           ┌───▼────┐  fail: back to the producer (or Revise for external changes)
           │ Verify │──────────────►
           └───┬────┘
               │ pass on head X
           ┌───▼────┐  base update creates head Y ──► Verify again
           │  Land  │──► merged / needs-human
           └────────┘
```

## Boundaries

- **Improve never changes behavior.** If its change alters an existing test expectation, a public
  API, or a user-visible output, the change is rejected as Improve and filed as a Build idea.
- **Build never implements without an approved spec.** tolva may propose ideas and drive the
  discussion, but only the owner approves what gets built.
- **Verify never writes code.** It judges and explains; fixes come from the stage that produced the
  change, or from Revise for changes tolva did not produce.
- **Land never judges.** It merges only heads that Verify passed, and sends any new head back.
- **Verify and Land ignore origin except through policy.** Origin selects the policy entry, and
  Verify uses the spec or signal behind a change as extra evidence when one exists.

## Flow control

Verify throughput, and the owner attention it cannot replace, bounds the whole system. Improve opens
new pull requests only while the repository's open Improve changes are below its WIP limit.

## Getting started order

Verify and Land first: they pay off immediately on Dependabot, Renovate, and human pull requests,
and every other stage depends on them. Improve second, starting with rules whose verification is
fully mechanical. Build last.
