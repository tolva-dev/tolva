---
title: Web UI
description: Serve the local dashboard with operate:serve to see decisions, runs, indicators, and features, and answer decisions.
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

Top to bottom:

1. **Decisions waiting for you**, each with a button per answer (`accept` and `reject` for a verdict,
   `discuss`, `park`, and `drop` for an idea), an argument field where the answer takes one, and an
   optional reason.
2. **Pull requests**: each one's latest command and outcome.
3. **Rates** of the last 90 days: merged, closed, reverted, and how often a person was needed, per
   origin and Improve rule.
4. **Recent runs.**
5. **Indicators** of the default branch, charted with their high-water mark and each dip, near
   breach, or breach marked, with a table of the latest value, best, drawdown, and trend.
6. **Aspects and trade-offs**: the net score of the default branch over its recorded commits,
   charted, each aspect's score and trend, which aspect paid for which, and the last merges' nets.
7. **Features** by status, with each claim marked pass, fail, error, or not recorded.

The page refreshes on its own, and loads nothing from elsewhere. Its data comes from the run log and
the daemon's clones, so run it on the machine that runs the daemon.

## Answering from the UI

An answer posts the same `/tolva <verb>` comment `tolva decide` posts, with your own credential. It
is refused when only a GitHub App is configured, since comments written as the app never count.
With `--dry-run` on `operate:serve`, nothing is posted.

A local website must not be able to answer for you, so an action is refused unless the request
comes from the page itself: the `Host` is a loopback name, the `Origin` matches it, and it carries
the action token, which is printed on startup and embedded in the page.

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

`GET /api/operate:log`, `/api/operate:rates`, `/api/operate:indicators`, `/api/operate:features`,
`/api/operate:decisions`, and `/api/quality:tradeoff` take those commands' options as query parameters and return the same JSON
envelopes the CLI prints with `--json`. The commands are in the
[CLI reference](../reference/cli.md#operate).
