# Revise

Revise repairs a pull request that cannot land as it is: it fixes failing checks and resolves
conflicts with the base, then hands the new head back to Verify. It is a small producer: it never
judges the change and never adds to what the change does.

## Trigger

`stage:revise` on one pull request, proposed by the daemon's `revise` loop for every open pull
request head. Each run reads the pull request and decides at most one step with a pure function,
expecting the head it saw ([reconcile](../structure/reconcile.md)). There is something to repair
when the pull request conflicts with its base, or when a check on its head other than
`tolva/review` failed.

## Push policy

tolva pushes only to a branch in the repository itself whose origin `revise.push` lists (`human`,
`build`, `improve`; default `build` and `improve`). A fork's branch is never pushed to, and its
origin is `human` whatever it is named ([change](../overview/concepts.md#change)). For every other pull request, Revise pushes
nothing:

- a conflicting pull request owned by a registered update bot is repaired by asking that bot to
  rebase it (a comment or a body edit, as the bot defines), once per head;
- any other pull request is left to its author.

## Work it runs

Revise runs no work type and no recipe. On a branch it may push to, it prepares one commit in a
temporary worktree of the head:

| Repair         | What runs                                                                                                                                                                                                                    |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Conflict       | Merge the base. Lockfile conflicts (the lockfile names the registered ecosystems declare) are regenerated with `revise.lockfile`; conflicts in source files go to one `resolve-conflicts` edit; then `revise.test` must pass |
| Failing checks | Run the `revise.fix` commands and commit; when `revise.test` still fails, one `repair-tests` edit gets the failing output as data. Needs `revise.fix` or `revise.test`                                                       |

Both edits are bounded edit tasks of the [agent contract](../interfaces/agent-contract.md); there
is no judgment task.

## Gates

- **Tests.** With `revise.test` set, a repair is pushed only when it passes; a resolved conflict
  whose tests fail is escalated.
- **No test weakening.** An agent change that removes assertions or skips tests is refused.
- **One revision per head.** A head Revise already revised, or on which its agent was blocked, is
  not tried again until it changes.
- **`revise.attempts`** (default 3): once that many attempts are recorded on the pull request,
  Revise escalates instead of trying again.
- **The head has not moved.** The commit is pushed with the head it was prepared on as a lease.

## Output

A push to the pull request's branch with a comment saying what was repaired and the agent's notes,
or a rebase request to the bot that owns it. A conflict it cannot resolve, a blocked agent, or the
attempt limit labels the pull request `tolva:needs-human` with a comment saying why. The new head
goes through Verify like any other.

## Boundaries

- **Revise never decides a change is correct.** Verify judges the new head as it judges any other.
- **Revise never pushes outside its policy.** An author's branch it may not push to is only ever
  asked to rebase, through the bot that owns it.
- **History is never rewritten.** Revise merges the base; it never rebases or force pushes.
