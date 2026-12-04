---
title: Decisions and /tolva commands
description: The questions only people answer, where tolva asks them, and how a /tolva comment counts as an answer.
sidebar:
  order: 5
---

Some questions tolva must not answer itself: whether a change that needs a decision may land, which
approach a spec takes, whether an idea is worth discussing. Each is a **decision**, and every
decision works the same way.

```
code asks ──► decision ──► you answer ──► code resolves ──► the chosen option, or the default
```

## Topics

| Topic         | Asked on                                          | Answers                                      | Without an answer         |
| ------------- | ------------------------------------------------- | -------------------------------------------- | ------------------------- |
| `verdict`     | A pull request with blocking or deciding findings | `accept [fingerprint]`, `reject [reason]`    | Waits                     |
| `breach`      | A decision issue for an indicator no rule can fix | `accept`, `hold`, `wait`                     | Waits                     |
| `suppression` | A decision issue                                  | `accept`, `reject`                           | `reject` after 14 days    |
| `idea`        | The idea's issue, after triage                    | `discuss`, `park`, `drop`                    | Waits                     |
| `spec`        | The discussion issue, after each Build round      | `approve`, `choose <option>`, `park`, `drop` | Waits                     |
| `work-type`   | A planned issue or a pull request                 | `type <work-type>`                           | The classification stands |

Every verb, with what it does, is in the [/tolva commands reference](../reference/tolva-commands.md).
Plugins can add topics of their own.

## Answering

Write the command on its own line in a comment where the decision was asked:

```
/tolva <verb> [argument] [reason…]
```

An answer counts only when all of these hold:

| Rule      | Check                                                                                       |
| --------- | ------------------------------------------------------------------------------------------- |
| Authority | The author has write access to the repository                                               |
| Not tolva | The comment is not one tolva wrote                                                          |
| Current   | It was written after the version it answers (for a pull request, after the head was pushed) |
| Open      | The decision is still asked and not answered yet                                            |

Answers on one version add up, but a stopping answer (`reject`, `drop`) wins over every other,
because stopping is always safe. Once tolva has acted (merged, closed), later answers change nothing.

## Where to answer

The forge is the source of truth, so a lost run log or a second machine never loses an answer.

| Channel                           | How it reaches GitHub                       |
| --------------------------------- | ------------------------------------------- |
| A comment                         | Directly                                    |
| `tolva decide <n> <verb>`         | Posts the comment with your own credentials |
| The [web UI](../guides/web-ui.md) | The same as `tolva decide`                  |

`tolva decide` refuses when only a GitHub App is configured, because comments written as the app
never count. `tolva operate:decisions` lists every decision waiting for you.

## Asking quietly

- One open decision per topic and subject; asking again updates the question.
- A decision about a pull request is asked in its report. An issue is opened only when nothing fits,
  at most one new decision issue per repository per day.
- Every question states what tolva will do without an answer, and when.

The daemon can also send new decisions to you by webhook, Slack, email, or a desktop toast
([notifications](../guides/notifications.md)); you still answer on GitHub.
