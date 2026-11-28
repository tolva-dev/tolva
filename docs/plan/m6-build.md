# M6 Build

Turn ideas into new features through planning discussions with the owner. Implementation details
stay open in the design, so M6 starts by settling them.

## Tasks

### Decide

- [ ] Where discussions happen (issue comments, web UI, chat) and how they are mirrored
- [ ] How an approved spec is implemented: one agent per planned issue or one per spec
- [ ] Whether acceptance criteria become required verdicts automatically

### Discussion

- [ ] Idea intake from labeled issues and the web UI; tolva proposals filed as ideas
- [ ] Discussion rounds: research, options, questions, spec drafts
      ([build.md](../design/stages/build.md))
- [ ] Running summary of decisions and open questions kept at the top of the thread
- [ ] Explicit discussion states: discussing, waiting for the owner, approved, parked, dropped
- [ ] `tolva build <idea>`

### Spec and plan

- [ ] Spec format with scope, non-goals, approach, acceptance criteria, risks
- [ ] Approval moves the spec's features to `goal`; `goal` becomes `invariant` when claims pass
- [ ] Ideas checked against the purpose before discussion starts
- [ ] Splitting an approved spec into issues linked to it

### Implementation

- [ ] Agent implementation of planned issues; pull requests enter Verify with origin `build`
- [ ] Acceptance criteria fed to Verify as behavior cases

## Exit criteria

- One feature of tolva itself goes from idea to merged pull requests through Build, with every
  decision recorded in its discussion.

## Out of scope

Autonomous approval of ideas or specs.
