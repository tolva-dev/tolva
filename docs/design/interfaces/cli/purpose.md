# `purpose` commands

Commands about the [purpose](../../model/purpose.md).

## `purpose:show`

Scope `read`. Prints the purpose summary with the weight of each quality aspect and the count
tolerance that weight resolves to, and any problems found while parsing `.tolva/purpose.md`.

```
tolva purpose:show
```

`result`: `path`, `written` (whether the file exists), `summary`, `issues`, and `qualities`: per
aspect, its `weight` (`normal` when unset) and `countTolerance`.

The purpose lives in `.tolva/purpose.md` and changes through a normal pull request, which Verify
reports as a purpose change for the owner.
