# CLI

Every capability is a CLI command first. The daemon and the web UI call the same operations and
consume the same output a person reads.

## Commands

Commands are named `category:command`. Categories follow the [model](../../model/README.md) and the
[stages](../../stages/README.md), so a command's name says what it works on.

| Category  | Commands                                                                        | Works on                                          | Document                 |
| --------- | ------------------------------------------------------------------------------- | ------------------------------------------------- | ------------------------ |
| `repo`    | `init`, `status`, `doctor`, `modules`, `ledger`, `decisions`, `triage`          | The repository as a whole                         | [repo.md](repo.md)       |
| `purpose` | `show`                                                                          | The purpose                                       | [purpose.md](purpose.md) |
| `feature` | `list`, `show`, `cases`, `propose`, `retire`, `promote`                         | Features and their claims                         | [feature.md](feature.md) |
| `quality` | `check`, `record`, `sbom`, `fix`                                                | Quality aspects, indicators, and signals          | [quality.md](quality.md) |
| `stage`   | `build`, `improve`, `learn`, `verify`, `review`, `revise`, `land`, `decide`     | Ideas and pull requests moving through the stages | [stage.md](stage.md)     |
| `operate` | `daemon`, `serve`, `decisions`, `log`, `rates`, `indicators`, `features`, `app` | Running the other commands and recording them     | [operate.md](operate.md) |

`tolva <category>` lists the commands in a category; `tolva help` lists all of them by category.

## Two binaries

`tolva` (`@tolva/cli`) has every command. `tolva-ci` (`@tolva/ci`) has only the ones a CI job runs:
`quality:measure`, `quality:check`, `quality:record`, `quality:sbom`, and `stage:verify`, with the
same names, aliases, options, and output, since `@tolva/cli` runs them from `@tolva/ci`. It
leaves out the daemon, the web UI, and the stages that edit code. The
[CI contract](../ci-contract.md#the-ci-package) gives the package boundary and its budget.

## Aliases

Commands people type often have a short alias:

| Alias           | Command         |
| --------------- | --------------- |
| `tolva init`    | `repo:init`     |
| `tolva status`  | `repo:status`   |
| `tolva check`   | `quality:check` |
| `tolva fix`     | `quality:fix`   |
| `tolva build`   | `stage:build`   |
| `tolva improve` | `stage:improve` |
| `tolva verify`  | `stage:verify`  |
| `tolva review`  | `stage:review`  |
| `tolva land`    | `stage:land`    |
| `tolva decide`  | `stage:decide`  |

Aliases are a public interface and are added sparingly. An alias never equals a category name.
Documentation, JSON schemas, logs, and error messages always use the full name.

## Effect scopes

Every command declares the furthest it reaches. `tolva help` shows the scope next to each command.

| Scope      | May change                                                                   | Commands                                                                                                                                                                                                                                      |
| ---------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `read`     | Nothing                                                                      | `repo:status`, `repo:doctor`, `repo:modules`, `purpose:show`, `feature:list`, `feature:show`, `quality:check`, `quality:sbom`, `operate:log`, `operate:rates`, `operate:usage`, `operate:indicators`, `operate:features`, `operate:decisions` |
| `worktree` | Local files: a working tree, or tolva's own caches and temp directories      | `quality:fix`, `operate:prune`                                                                                                                                                                                                                |
| `forge`    | Branches, pull requests, check runs, comments, labels, merges, the forge app | `repo:init`, `repo:ledger`, `repo:decisions`, `repo:triage`, `quality:record`, `feature:cases`, `feature:propose`, `feature:retire`, `feature:promote`, all `stage:*`, `operate:app`                                                          |
| `process`  | Runs other commands over time                                                | `operate:daemon`, `operate:serve`                                                                                                                                                                                                             |

`read` and `worktree` commands are safe to run anywhere, including CI without write tokens.
Changes to `.tolva/` that the owner must approve always go through a pull request.

## Output

Every command prints a human table by default and the same data as JSON with `--json`:

```jsonc
{
  "schema": "tolva.quality.check/v1", // tolva.<category>.<command>/<version>
  "repo": "owner/name",
  "commit": "9a1b2c3",
  "result": {}, // command-specific, documented per command
  "effects": [
    // what the command changed, or would change
    {
      "kind": "pull-request",
      "target": "tolva/init",
      "applied": true,
      "ref": "https://github.com/owner/name/pull/123",
    },
  ],
  "errors": [],
}
```

- `effects` lists every outside change: file writes, pushes, pull requests, check runs, comments,
  labels, merges, history records. With `--dry-run`, every effect has `applied: false` and none
  happens. The daemon appends effects to the run log; the web UI renders them.

## Global options

| Option              | Effect                                                           |
| ------------------- | ---------------------------------------------------------------- |
| `--json`            | Print the result as the JSON envelope above                      |
| `--dry-run`         | Report effects with `applied: false` and apply none              |
| `--input <file\|->` | Read a previous command's JSON output into the command's context |
| `-h`, `--help`      | Show help, for one command when given after it                   |
| `-v`, `--version`   | Show the version                                                 |

Each command's own options are listed under its heading in the category document.

## Exit codes

| Code | Meaning                                                              |
| ---- | -------------------------------------------------------------------- |
| 0    | Done, or passed                                                      |
| 1    | A negative result: a failed verdict, or a `--fail-on` filter matched |
| 2    | An error prevented the command from finishing                        |
| 3    | Waiting: a decision from the owner or another process is needed      |
| 75   | `operate:daemon` drained to restart on new code, for its supervisor  |

## Configuration layers

| Layer      | Location                     | Contents                                                                     |
| ---------- | ---------------------------- | ---------------------------------------------------------------------------- |
| Repository | `.tolva/` in the repository  | Purpose, features, modules, indicator overrides, commands, repository policy |
| Owner      | `~/.config/tolva/config.yml` | Repositories, agents, global policy, notifications, limits                   |
| Secrets    | Environment                  | Tokens and API keys                                                          |

Repository config travels with the code; owner config never enters a repository.
