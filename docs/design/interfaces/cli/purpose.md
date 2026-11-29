# `purpose` commands

Commands about the [purpose](../../model/purpose.md).

## `purpose:show`

Scope `read`. Prints the purpose with the default tolerance each quality weight resolves to, and
any indicator overrides from `.tolva/config.yml`.

`result`: purpose text, users and use, non-goals, weights, resolved tolerances per indicator.

## `purpose:edit`

Scope `worktree`. Opens `.tolva/purpose.md` in the editor and validates it on save: known quality
aspects, known weights, required sections. The change reaches the repository through a normal pull
request, which Verify reports as a purpose change for the owner.

`result`: validation outcome and the tolerances that changed because of new weights.
