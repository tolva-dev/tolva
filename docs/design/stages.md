# Stages

Work is split into three stages because they differ in who decides, what starts them, and how
done is proven.

| | Build | Improve | Land |
| --- | --- | --- | --- |
| Starts from | Human intent (issue) | A signal | An open pull request |
| Produces | A pull request | A pull request | A merge, or an escalation |
| Changes behavior | Yes | Never | Only to fix the change it lands |
| Who decides what to do | The owner | Policy and rules | Policy |
| Done is proven by | Owner acceptance | The rule no longer fires | Required verdicts on the exact head |
| Cadence | On demand | Scheduled detection, WIP-limited | Continuous reconcile |
| Concurrency | Parallel | Parallel within WIP limit | Verify in parallel, merge serially per repository |

```
        intent                    signal
          │                         │
       ┌──▼───┐                 ┌───▼────┐
       │Build │                 │Improve │
       └──┬───┘                 └───┬────┘
          │  pull request           │  pull request
          └──────────┬──────────────┘
   Dependabot,       │
   Renovate,  ───────►
   people            │
                  ┌──▼──┐
                  │Land │──► merged / needs-human
                  └─────┘
```

## Boundaries

- **Improve never changes behavior.** If its change alters an existing test expectation, a public
  API, or a user-visible output, the change is rejected as Improve and filed as a Build issue.
- **Build never decides what to build.** It may propose ideas, but a proposal becomes a task only
  after the owner accepts it.
- **Land never cares about origin except through policy.** It runs the same machinery for every
  pull request; origin only selects the policy entry.

## Flow control

Land throughput is the bottleneck of the whole system. Improve opens new pull requests only while
the repository's open Improve changes are below its WIP limit, so unattended work never outgrows
the owner's capacity to review what policy does not merge on its own.

## Getting started order

Land first: it pays off immediately on Dependabot, Renovate, and human pull requests, and it is the
gate the other stages depend on. Improve second, starting with rules whose verification is fully
mechanical. Build last.
