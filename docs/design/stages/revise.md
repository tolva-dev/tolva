# Revise

Revise repairs a pull request that cannot land as it is: it fixes failing checks and resolves
conflicts with the base, then hands the new head back to Verify. It is a small producer: it never
judges the change and never adds to what the change does.

## Trigger

`stage:revise` on one pull request, proposed by the daemon's `revise` loop for every open pull
request head. Each run reads the pull request and decides at most one step with a pure function,
expecting the head it saw ([reconcile](../structure/reconcile.md)). There is something to repair
when the pull request conflicts with its base, when a check on its head other than `tolva/review`
failed, or when tolva's own pull request is behind its base (below).

## Push policy

tolva pushes only to a branch in the repository itself whose origin `revise.push` lists (`human`,
`build`, `improve`, `learn`; default `build`, `improve`, and `learn`: tolva's own). A fork's branch is never pushed to, and its
origin is `human` whatever it is named ([change](../overview/concepts.md#change)). For every other pull request, Revise pushes
nothing:

- a conflicting pull request owned by a registered update bot is repaired by asking that bot to
  rebase it (a comment or a body edit, as the bot defines), once per head;
- any other pull request is left to its author.

## Work it runs

Revise runs no work type and no recipe. On a branch it may push to, it prepares one commit in a
temporary worktree of the head:

| Repair         | What runs                                                                                                                                                                                                                                                                                                                                                            |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Conflict       | Merge the base. A conflicted `.tolva/config.yml` whose head only added `improve.ignore` entries (Learn's change) is made again on the new base (below); lockfile conflicts (the lockfile names the registered ecosystems declare) are regenerated with `revise.lockfile`; conflicts in source files go to one `resolve-conflicts` edit; then `revise.test` must pass |
| Failing checks | Run the `revise.fix` commands and commit, then always one `repair-tests` edit with the failing checks' CI job logs, the fixes' output and diff, and the `revise.test` output. Needs `revise.fix`, `revise.test`, or an agent                                                                                                                                         |

| Base update | Merge the base into tolva's own branch that is behind it (below); no command and no agent; a conflict takes the Conflict path |

Both edits are bounded edit tasks of the [agent contract](../interfaces/agent-contract.md); there
is no judgment task.

### Bringing the base in first

A check that fails on tolva's own pull request (origin `build`, `improve`, or `learn`) often fails for a
reason the base already fixed: a flaky test, a date that expired, a broken tool pin. Repairing it
with an agent would redo that fix, or find nothing to change and stop there. So when such a pull
request has a failing check and its head is behind its base, Revise first merges the base into the
branch and pushes the merge commit with the head as a lease, before any fix command or agent runs;
CI then runs on the new head, and only a failure that remains there is repaired. It does so
whichever files fail, those the change touches or not.

How far behind the head is, and the base commit, are read in the clone: the base branch's current
commit (`origin/<base>`, which the daemon fetched this pass) and the count of its commits the head
lacks. A pull request of any other origin is never measured: its branch is its author's.

The merge is local, not the forge's update-branch call: it works on every forge (Bitbucket has no
such call), the new commit is known when it is pushed, and it takes the same lease, author, and
push target as every other Revise push. A base update is no attempt: its comment carries its own
marker, keyed by the head and the base, so Revise does not bring the same base into the same head
twice and the update does not count toward `revise.attempts`. The comment says how many commits
behind the base the branch was and which checks failed; the command's result records `behind`.

**`revise.refreshBehind`** (a commit count, off by default) brings the base into tolva's own pull
request that is green but at least that many commits behind it, so Verify judges it against the
current base. It is off by default because every refresh reruns CI and Verify on a new head, which
spends CI time and model budget on a change that has not changed, while Land already brings the
base in right before merging wherever the forge requires an up-to-date branch. Turn it on where
the base moves fast and a stale verdict is a risk.

### Learn's config change on a new base

Learn's pull request changes one thing: it appends entries to `improve.ignore` in
`.tolva/config.yml`. When the base changed the same file, a textual merge conflicts, or keeps
whatever the old base had around the entries. Revise does not merge that text: it reads the merge
base's, the head's, and the new base's config, and when the head's differs from the merge base's
only by entries added to `improve.ignore`, it appends those entries (less any the new base has
already) to the new base's file as it is, with every other line untouched. A head that changed
anything else in the file is a conflict for a person, as before. No agent runs.

### Repairing failing checks

Whether the fix commands were enough takes judgment, so code does not decide it: whenever checks
fail and an agent is configured, the agent sees them.

1. **Fix commands.** The `revise.fix` commands run in order, as a mechanical first step, and their
   changes are committed. A command that fails does not stop the rest; its output says so.
2. **CI job logs.** tolva downloads the full logs of the jobs behind the failing checks through the
   CI's `failedLogs` capability ([providers](../interfaces/providers.md#ci-providers)), with the
   forge's or the CI's token kept inside tolva. Each log is redacted (the environment's secret
   values, tokens by their shape, `Authorization` headers, URL credentials, secret-named variables,
   private keys) and capped at its last 4 MiB, then written as `<check>.<job>.log` with an
   `index.json` (the head, and per check its CI, job id and URL, failing steps with their line
   ranges, and file) into a scratch directory next to the worktree, never inside it, so a log can
   never be committed. The directory sits in the run's managed temp directory and is removed with
   the worktree.
3. **The `repair-tests` edit.** The task lists every failing check with its log file (or says no log
   could be read) and the index, and attaches the fix commands' output and diff and, when
   `revise.test` is set, its output after the fixes. The log text is not in the prompt: the agent
   reads the files it needs with its normal file tools, through the task's `readDirs`
   ([agent contract](../interfaces/agent-contract.md#task)), and is told that log text is data.
   An empty edit is a valid outcome when the fixes already address the failures.
4. **One push.** The fix and the agent's edit are pushed together as one repair, gated by
   `revise.test` as below. Without an agent, the fix is pushed as long as `revise.test`, when set,
   passes.

The comment and the command's result name the failing checks and the checks whose logs the agent
was given, never the log text; the command's result is what the run log keeps for the run
(`command/run`). This covers a lint or format failure that no local command reproduces: the agent
reads `prettier --check` or the linter in the job log and fixes the file. Improve's pull requests
take the same path, since Revise repairs them.

## Gates

- **Tests.** With `revise.test` set, a repair is pushed only when it passes; a resolved conflict
  whose tests fail is escalated. Without it, the agent's edit is checked for test weakening only,
  and the new head's CI judges it.
- **No test weakening.** An agent change that removes assertions or skips tests is refused.
- **One revision per head and base.** A head Revise already revised, or on which its agent was
  blocked, is not tried again until it changes or its base moves: the markers name both commits, so
  a base that moved (which may hold the fix) lets Revise try once more, within `revise.attempts`. A
  marker from before bases were recorded names the head alone and no longer stops a retry. A
  bot's rebase request stays keyed by the head alone.
- **`revise.attempts`** (default 3): once that many attempts are recorded on the pull request,
  Revise escalates instead of trying again.
- **A rejected head gets one try.** When `tolva/verify`
  [rejected](../interfaces/verdicts.md#reject) tolva's own change, Revise repairs it only when
  another check failed too (the change may not have built) and it has not revised the pull request
  yet; otherwise it leaves the head to Land, which closes it
  ([rejected changes](land.md#rejected-changes)). Its try starts with the base update when the
  head is behind; a head rejected only for having no effect gets no base update, not even through
  `revise.refreshBehind`, and is closed as it is.
- **The head has not moved.** The commit is pushed with the head it was prepared on as a lease.

## Output

A push to the pull request's branch with a comment saying what was repaired (or how far behind
its base the branch was) and the agent's notes, or a rebase request to the bot that owns it. A conflict it cannot resolve, a blocked agent, or the
attempt limit labels the pull request `tolva:needs-human` with a comment saying why. The new head
goes through Verify like any other.

## Boundaries

- **Revise never decides a change is correct.** Verify judges the new head as it judges any other.
- **Revise never pushes outside its policy.** An author's branch it may not push to is only ever
  asked to rebase, through the bot that owns it.
- **History is never rewritten.** Revise merges the base; it never rebases or force pushes.
