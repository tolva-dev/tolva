---
title: Concepts
description: The nouns tolva works with, in one line each, and where each is explained.
sidebar:
  order: 0
  label: Overview
---

tolva's vocabulary is small. Each noun has one meaning everywhere: in the CLI, the reports, and the
configuration.

| Noun      | In one line                                                              | Page                                                           |
| --------- | ------------------------------------------------------------------------ | -------------------------------------------------------------- |
| Purpose   | Why the product exists and which qualities matter                        | [Purpose and features](purpose-and-features.md)                |
| Feature   | What the product does, with acceptance claims                            | [Purpose and features](purpose-and-features.md)                |
| Signal    | A piece of a gap a deterministic check found                             | [Signals and indicators](signals-and-indicators.md)            |
| Indicator | A measured proxy for a quality, with a high-water mark and a tolerance   | [Signals and indicators](signals-and-indicators.md)            |
| Stage     | Build, Improve, Verify, Revise, Land: what tolva does with a change      | [Stages](stages.md)                                            |
| Work type | What kind of work it is, such as `bug-fix`; decides the recipe           | [Work types and recipes](work.md)                              |
| Recipe    | The ordered steps and gates that do a work type                          | [Work types and recipes](work.md)                              |
| Change    | A pull request, whoever opened it; its origin selects the policy         | [Stages](stages.md#origins)                                    |
| Verdict   | The result of one verification against one exact commit                  | [Verdict and land rules](../guides/verdict-and-land-rules.md)  |
| Decision  | A question only a person answers, with `/tolva` commands                 | [Decisions](decisions.md)                                      |
| Policy    | Declarative rules, read from the base branch, that say what tolva may do | [Trust and safety](trust-and-safety.md)                        |
| Run log   | The local, append-only record of everything tolva saw and did            | [Trust and safety](trust-and-safety.md#everything-is-recorded) |

The full design, with the reasoning behind each choice, is in the
[design documents](https://github.com/tolva-dev/tolva/tree/main/docs/design).
