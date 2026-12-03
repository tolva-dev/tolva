---
title: Troubleshooting
description: Diagnose a setup with repo:doctor and fix skipped modules, missing tools, waiting commands, and rate limits.
sidebar:
  order: 10
  label: Troubleshooting and FAQ
---

## Start with repo:doctor

```sh
tolva repo:doctor          # in a clone of the repository
tolva repo:doctor --json   # the same, as data
```

It checks the Node.js version, git, the configuration (including deprecated owner config
sections), the recipes, the purpose, the fix tools, each module's local tools, and who tolva acts
as. Every check that is not `ok` names its fix. It exits with 1 only for a `problem`.

## A module is skipped

`tolva check` lists skipped modules with the reason, and `tolva repo:modules` shows each module's
requirements.

| Reason                                 | Fix                                                                                                                                        |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| A local tool is not installed          | Install it at the version `repo:doctor` names, or set `tools.fetch: true` in the owner config to let tolva fetch pinned npm and PyPI tools |
| The tool is at another version         | tolva runs only the exact pinned version; install that one                                                                                 |
| A CI artifact is missing               | Pass the report to the gate action ([the gate in CI](../getting-started/gate.md#inputs))                                                   |
| `opt-in: set modules.<id>.<key>: true` | The tool would load repository code; set the key on the default branch if you trust it                                                     |

- A tool only some providers need, such as gitleaks for `secrets`, is optional: the module runs its
  other providers without it.
- A tool that crashes or times out skips only the rules that read it.
- In CI tools come from the runner's PATH only. Install them in the job, or allow fetching there with
  `tools.fetchInCi`.
- `tools.fetch` never fetches binary tools, and a repository's config cannot turn it on.
- `deps/libyear` asks npm, crates.io, and PyPI for release dates. On an offline machine set
  `tools.registryLookups: false` in the owner config; the value is then missing, with the reason on
  the `package-ages` provider. `tools.registryBudgetSeconds` bounds the lookups per run.

## A fix is skipped

Deterministic fixes that run a package manager (`pnpm`, `cargo`, …) are skipped when the tool is
missing; `repo:doctor` names it as a `fix-tool` warning.

## Nothing happens on a pull request

- **No `tolva/verify` at all**: the gate workflow is not on the default branch yet, or the job has no
  `statuses: write` and `pull-requests: write` permission. Pull requests from forks get the report in
  the job summary only.
- **The review never runs**: `stage:review` runs only on heads whose `tolva/verify` passed, and skips
  documentation-only changes. `tolva review <pr> --force` overrides both.
- **Land does not merge**: no land rule allows it (the default only comments), the head is not the
  one Verify passed, `tolva/review` failed or needs a decision, or another pull request is ahead in
  the merge train (`tolva:queued`). `tolva land <pr> --dry-run` prints the state and the reason.
- **Everything stopped**: look for an open issue or pull request labeled `tolva:hold`.

## A command exits with 3

Exit code 3 means it stopped to wait, not that it failed: a verdict that needs a decision, a review
waiting for an external reviewer, a repair whose new head waits for Verify, a held repository, or a
head that moved. Run it again later, or let the daemon do it.

## An answer did not count

The Verify report lists each answer that did not count and why. The usual reasons: the comment was
written before the latest push, the author has no write access, the verb is not an option of the
open decision, or it was posted as the GitHub App (`tolva decide` always uses your own token).

## Work is limited

`limited` in the daemon's output is not an error. A daily model budget, a write rate limit (one new
issue per run, one decision issue per repository per day), or a WIP limit held the item back, and
it is retried on a later pass. `tolva operate:log --kind work/limited` shows why.

## GitHub rate limits

- tolva polls with conditional requests, so an unchanged repository costs no rate limit. Raise
  `--poll` and `--interval` if a large set of repositories still runs out.
- A GitHub App has its own rate limit per installation, separate from your user's
  ([identity](../getting-started/identity.md)).
- An external reviewer that was rate limited (CodeRabbit's "Review rate limited") makes a
  `review/unavailable` finding that needs a decision.

## Where to look

| Question                             | Command                                            |
| ------------------------------------ | -------------------------------------------------- |
| What did tolva do on a pull request? | `tolva operate:log --pr <n>`                       |
| What waits for me?                   | `tolva operate:decisions`                          |
| Where does the repository stand?     | `tolva status`                                     |
| Why did a run do nothing?            | Run the command with `--dry-run` and read `result` |

Still stuck: [open an issue](https://github.com/tolva-dev/tolva/issues).
