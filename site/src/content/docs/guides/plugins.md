---
title: Writing plugins
description: What a tolva plugin is, how it is loaded and trusted, and where the full guide with an example per category lives.
sidebar:
  order: 9
---

Everything concrete in tolva is a plugin: the checks, GitHub, Claude and Codex, CodeRabbit,
Dependabot and Renovate, the languages, the CI services, and the report formats. A plugin of your
own adds to the same registries the built-ins fill, and no stage changes.

This page is the overview. The full guide, with a minimal, typechecked example for every category,
is [Writing tolva plugins](https://github.com/tolva-dev/tolva/blob/main/docs/guides/plugins.md) in
the repository, next to the examples it links.

## What a plugin is

A module whose default export is a `Plugin`, typed with `definePlugin` from `@tolva/plugin` (a
package with no dependencies):

```ts
import { definePlugin } from '@tolva/plugin';

export default definePlugin({ name: 'tolva-plugin-example', modules: [exampleModule] });
```

| Field                               | Adds                                        |
| ----------------------------------- | ------------------------------------------- |
| `modules`                           | Check modules: providers and rules          |
| `ecosystems`                        | A language or package manager               |
| `ci`                                | A CI service                                |
| `forges`                            | A code host                                 |
| `agents`                            | An agent runner                             |
| `reviewers`                         | An external reviewer                        |
| `bots`                              | An update bot                               |
| `reports`                           | A report format                             |
| `notifiers`                         | A notification channel                      |
| `events`                            | Run log event kinds                         |
| `topics`, `asks`                    | Decision topics and the code that asks them |
| `releaseRegistries`                 | Where tools publish versions, for tool pins |
| `workTypes`, `taskKinds`, `recipes` | Kinds of work and the recipes that do them  |
| `producers`                         | Measurements for `tolva measure`            |

Packages are named `tolva-plugin-<name>` or `@scope/tolva-plugin-<name>`. A published package ships
JavaScript; a local `.ts` file works through Node's type stripping.

## Loading

```yaml
# .tolva/config.yml, or plugins: in the owner config for every repository
plugins:
  - tolva-plugin-gleam # a package, from the installed node_modules
  - ./tools/tolva/rules.ts # a file, from the repository root
```

Built-ins load first, then the owner's plugins, then the repository's, then the repository's own
pattern `rules:`. A plugin adds next to the built-ins and cannot override one. `tolva repo:modules`
lists what loaded; a plugin that fails to load stops the command with the reason.

For a repository that only needs a few regular-expression checks, pattern `rules:` in
`.tolva/config.yml` need no plugin at all
([repository configuration](../reference/repository-config.md)).

## Trust

A plugin is code that runs with the permissions of whoever runs tolva.

- **Only merged plugin code runs unattended.** Commands that judge a pull request read the plugin
  list from its base branch, and load a relative plugin file from that branch's commit, not the
  checkout.
- **Plugins return values; tolva writes.** Forges, bots, reviewers, and rules return normalized
  values, intents, and file edits; every comment, push, review, and merge goes through tolva's
  writer.
- **Tools never come from the repository.** A module's local tools resolve from your PATH, and a
  tool that runs repository code needs the repository's opt-in.
