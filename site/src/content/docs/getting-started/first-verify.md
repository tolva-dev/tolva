---
title: Your first Verify
description: Read the tolva/verify report on a pull request and answer it with /tolva accept or /tolva reject.
sidebar:
  order: 6
---

Open a pull request after the setup pull request merged. The gate posts the `tolva/verify` status
and one report comment, updated in place for each new head.

## The verdict

| Verdict          | When                                            | Status posted                 |
| ---------------- | ----------------------------------------------- | ----------------------------- |
| `pass`           | Only findings for information, or none          | `success`                     |
| `needs-decision` | Nothing blocks, but a finding needs a person    | `pending`, "needs a decision" |
| `fail`           | At least one finding blocks                     | `failure`                     |
| `pending`        | A check is still running and nothing blocks yet | `pending`                     |

A verdict belongs to one exact commit. A new push starts over.

## Reading the report

The report leads with what needs you and collapses everything else, so you can stop reading as soon
as you know enough:

1. **Headline**: the verdict, what needs a person (`2 findings block the merge · 1 needs a
decision`), and the commands that answer it, or "Nothing needs a person."
2. **Identity**: the head commit, base, origin (`human`, `dependency`, `improve`, `build`), and
   the size of the change.
3. **Work type**: how the pull request was classified and how to change it.
4. **Blocks the merge / Needs a decision**: one line per finding, with its severity, message,
   evidence link, and a ready-to-copy `/tolva accept <fingerprint>`.
5. **Collapsed sections**: CI checks, indicators that moved, new signals, transition (lines changed
   against the budget, tests reduced), features, patch coverage, runtime checks, recipe evidence,
   findings for information, and changed files.
6. **Footer**: the tolva version, the base branch and commit the policy was read from, and the
   command to re-run it.

Links point into the head commit, so they stay valid after later pushes.

## Answering

Anyone with write access answers in a comment on the pull request, with the command on its own
line:

```
/tolva accept                      # every blocking and deciding finding on this head becomes information
/tolva accept 9011cb4837635a16     # only this finding
/tolva reject the budget is wrong  # fail this head, with a reason
```

- An answer counts only for the head it was written on: a new push clears it.
- A `reject` wins over every `accept` on the same head, since stopping is always safe.
- Comments written by tolva itself, or by someone without write access, never count. The next report
  lists the answers that did not count and why.

You can also answer from the terminal (`tolva decide <pr> accept`) or the [web UI](../guides/web-ui.md);
both post the same comment with your own credentials. All verbs are in the
[/tolva commands reference](../reference/tolva-commands.md).

## Running it locally

```sh
tolva verify 42 --dry-run   # judge pull request 42 and show the report without posting it
```

Locally, `stage:verify` downloads the head's CI artifacts from GitHub. Runtime checks run only with
`runtime.local: true` in your owner config.

## The review

The gate is deterministic. The model review, `tolva review <pr>`, runs on your machine on heads the
gate passed and posts a `tolva/review` status and a pull request review with line comments. The
daemon runs it for you; see [running the daemon](daemon.md) and
[external reviewers](../guides/external-reviewers.md).

What decides whether a finding blocks is [verdict rules](../guides/verdict-and-land-rules.md).
