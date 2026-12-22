---
title: Web UI
description: Serve the local dashboard with operate:serve to watch repositories, pull requests, indicators, and the scheduler, and answer decisions.
sidebar:
  order: 7
---

`tolva operate:serve` serves a local web page and an HTTP API over the same data the `operate:*`
commands read. The UI has no logic of its own: its one write calls `tolva decide`.

```sh
tolva operate:serve                 # http://127.0.0.1:7879
tolva operate:serve --port 8080
```

## What it shows

The header links every section and has a **Repository** field (`owner/name`) that the pages keep
as you move between them, and a theme switch (dark by default, light on request).

- **Overview** (`/`): every repository the run log names. Pick one to see its status (purpose,
  features, the last recorded commit), open work (decisions waiting and each pull request's latest
  command and verdict), aspects and trade-offs, and hotspots (complexity times churn).
- **Pull request** (`/pull?repo=…&number=…`, linked from every pull request number): the verdict,
  findings grouped into blocking, needing your decision, and for information, the trade-off table,
  the recipe's steps and evidence, feature claims, smoke and differential checks with links to their
  recordings, the decision waiting on it, the model calls, tokens, and cost recorded on it, and
  every command run.
- **Decisions**: each decision waiting for you with a button per answer (`accept` and `reject` for a
  verdict, `discuss`, `park`, and `drop` for an idea), an argument field where an answer takes one,
  and an optional reason.
- **Indicators**: each indicator of the default branch charted over the last 30, 90, or 365 days or
  everything, with its high-water mark and each dip, near breach, or breach marked by shape, and
  every value in a table.
- **Graph**: the import graph's indicators over time, and on request its import cycles, measured on
  the daemon's clone without recording anything.
- **Queue**: once the daemon reports its status, whether it runs, the forge quota left, each
  flat-rate plan window against your ceiling with its reset, the model budgets (today's, and this
  month's where one is set; cost of metered calls), and the work running, stuck, waiting, and
  held back and why; and the work held back recently.
- **Usage**: what model calls cost or used over the last 30 or 90 days: metered calls with tokens,
  cache reads, the cost per day, and the cost per merged improvement; subscription calls with calls
  and tokens and each plan window's utilization, reset, and tolva's share; both apart in a mixed
  setup; and the top consumers by repository, stage, recipe, subject, and model
  ([`operate:usage`](agents-and-budgets.md#seeing-the-spend)).
- **Run log**: every event, filtered by repository, kind, subject, command, and date, each with a
  one-line summary and its full payload.

Pages refresh on their own while you are not typing, work at phone width, and load nothing from
elsewhere. Their data comes from the run log and the daemon's clones, so run it on the machine that
runs the daemon.

## Answering from the UI

An answer posts the same `/tolva <verb>` comment `tolva decide` posts, with your own credential. It
is refused when only a GitHub App is configured, since comments written as the app never count.
With `--dry-run` on `operate:serve`, nothing is posted.

A local website must not be able to answer for you, so an action is refused unless the request
comes from the page itself: the `Host` is a loopback name, the `Origin` matches it, and it carries
the action token, which is printed on startup and embedded in the page. Another site cannot embed
the pages or make the server read for it either.

## Serving beyond localhost

Bound to another address (`--host 0.0.0.0`), the page is readable by anyone who can reach it, and
actions are off unless the owner config allows them with a fixed token:

```yaml
# ~/.config/tolva/config.yml
serve:
  token: … # at least 32 characters
  remoteActions: true
```

The page then asks for the token instead of carrying it. Bind elsewhere only on a network you trust.

## The API

`GET /api/operate:log`, `/api/operate:rates`, `/api/operate:usage`, `/api/operate:indicators`, `/api/operate:features`,
`/api/operate:decisions`, and `/api/quality:tradeoff` take those commands' options as query parameters and return the same JSON
envelopes the CLI prints with `--json`. The commands are in the
[CLI reference](../reference/cli.md#operate).
