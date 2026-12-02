# Recipes

The recipe contract is in [interfaces/recipes.md](../interfaces/recipes.md#contract).

## Built-in recipes

`packages/plugins/recipes/builtin/` (`@tolva/plugin-recipes-builtin`) registers the work types, one
task kind per agent kind, and five recipes:

| Recipe              | Work type           | Steps                                                                                           | Caller                           |
| ------------------- | ------------------- | ----------------------------------------------------------------------------------------------- | -------------------------------- |
| `implement`         | `feature-slice`     | `implement` (`implement-plan`)                                                                  | `stage:build --implement`        |
| `improve-fix`       | `signal-fix`        | `fix` (`fix-signals`)                                                                           | `stage:improve`                  |
| `bugfix`            | `bug-fix`           | `reproduce` (`reproduce-bug`, evidence `failing-test`) → `fix` (`implement-plan`) → `red-green` | `stage:build --implement`        |
| `refactor`          | `refactor`          | `refactor` (`implement-plan`) → `differential`                                                  | `stage:build --implement`        |
| `dependency-update` | `dependency-update` | `review` (`dependency-review`)                                                                  | `stage:review` (as its judgment) |

- `implement` and `improve-fix` are the two edits that existed before recipes, with the same tasks,
  checks, rounds, and run log events; each stage binds its step and reads the edit outcome back.
- In `stage:build --implement`, every `implement-plan` step is the planned issue's
  `implement-plan` task and checks, and a `reproduce-bug` step is `reproduceTask` on the planned
  issue, checked to have written test files only (refused otherwise) without weakening any. The
  pull request is opened from the last agent step's edit when the recipe passes; a failing gate is
  a `rejected` round naming the gate.
- `red-green` runs only after a passing reproduction. It runs the tests at the base with the
  reproduction's test files copied over it, which must fail, then at the head, which must pass; with
  no test command it fails, since a bug fix without a runnable reproduction proves nothing.
- `differential` fails when the refactor changed a test file, then requires the tests to pass at the
  base and at the head alike.
- `dependency-update` is a recipe of its own rather than a reuse of `implement`: an update bot's
  pull request is never built by tolva, and reusing an edit recipe would make the type one Build
  could classify a planned issue as. Its one step names the judgment `stage:review` already makes
  on the update (the `dependency-review` kind), so `recipes.dependency-update` sets that call's
  agent (`agents.dependency-review`), guidance, and budget. The runner does not run judgment kinds
  (#316), and Build binds only `implement-plan` and `reproduce-bug`, so no stage runs it as steps.
