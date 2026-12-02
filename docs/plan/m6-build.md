# M6 Build

Turn ideas into new features through planning discussions with the owner. Implementation details
stay open in the design, so M6 starts by settling them.

## Tasks

### Decide

- [x] Where discussions happen (issue comments, web UI, chat) and how they are mirrored: in the
      idea's issue comments, the running summary in its body; the web UI answers through
      `stage:decide` like any decision
- [x] How an approved spec is implemented: one agent per planned issue (`implement-plan`), done
      when its acceptance claims pass
- [ ] Whether acceptance criteria become required verdicts automatically

### Discussion

- [ ] Idea intake from labeled issues and the web UI; tolva proposals filed as ideas
- [x] Discussion rounds: research, options, questions, spec drafts
      ([build.md](../design/stages/build/README.md)): one `build-round` call per round
- [x] Running summary of decisions and open questions kept at the top of the thread
- [x] Explicit discussion states: discussing, waiting for the owner, approved, parked, dropped
      (`tolva:discussing`, `tolva:spec-approved`, `tolva:parked`, closed; waiting is a round with
      no reply from someone with write access)
- [x] `tolva build <idea>` (`stage:build [idea]`; the daemon's `build` loop proposes it)

### Spec and plan

- [ ] Spec format with scope, non-goals, approach, acceptance criteria, risks (the draft has goal,
      scope, non-goals, and acceptance claims per feature; approach and risks are not drafted yet)
- [x] Approval through the `spec` decision (`/tolva approve`, bound to the spec revision), recorded
      as `tolva:spec-approved`
- [x] Approval moves the spec's features to `goal`: `stage:build` opens a pull request adding the
      spec's claims to `.tolva/features/*` as `goal`, and its merge is the owners' approval
      (`tolva:features-proposed`, then `tolva:features-goal`)
- [x] `goal` becomes `invariant` when claims pass: `feature:promote` (the daemon's `promote` loop)
      proposes it once every claim passed `features.promoteAfter` records in a row (default 3);
      merging is the owner's approval, and nothing demotes automatically
- [x] `feature:propose` and `feature:retire` open the owner's feature changes as pull requests
- [ ] Ideas checked against the purpose before discussion starts
- [x] Splitting an approved spec into issues linked to it: a `plan-spec` call per goal idea,
      recorded in the running summary, then one `tolva:planned` issue per planned pull request
      (`plan/<idea>/<key>`), and the idea labeled `tolva:planned` once all are open

### Implementation

- [x] Agent implementation of planned issues; pull requests enter Verify with origin `build`
      (`stage:build --implement`: one `implement-plan` edit per ready planned issue, branch
      `tolva/build/<idea>-<key>`, under `build.wip` and the `build-implement` budgets; the daemon's
      `build` loop proposes it)
- [ ] Acceptance criteria fed to Verify as behavior cases

## Exit criteria

- One feature of tolva itself goes from idea to merged pull requests through Build, with every
  decision recorded in its discussion.

## Out of scope

Autonomous approval of ideas or specs.
