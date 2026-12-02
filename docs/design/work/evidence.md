# Evidence and gates

Evidence is how a recipe shows a person, and later steps, why a step passed: the failing test a
reproduction wrote, the red-on-base, green-on-head run that proves it, the differential that shows a
refactor kept behavior. Gates are the same [verification](../stages/verify/README.md) principle
applied inside the work: whoever wrote a change never grades it, so every gate is code.

`runtime/recipes/evidence/` carries it to the people who review the result:

- **Collected.** `collectAttempts(record)` wraps the recorder a stage passes to `editAttempts`,
  passing every event on and keeping the `attempt/result`s; `recipeResultOf(outcome, attempts,
meta)` turns the outcome into a `RecipeResult`: every step's status, detail, agent, attempt
  kept, and evidence (never its edit outcome), each step's attempts, the test command its gates ran
  (`revise.test`), and the subject its agent calls are recorded on (`issue/<n>` for Build,
  `repository` for Improve).
- **In the pull request body.** `stage:build --implement` and `stage:improve` add a **Recipe
  evidence** block (`evidenceBlock`) when the recipe proved more than its edit: a step left
  evidence (a gate) or a step ran several attempts. It is one table row per step (gate, agent,
  attempt kept, evidence with its paths), one line per step that ran attempts (strategy, each
  attempt's agent, gate, new signals, and diff lines, the one kept, and those the budget skipped),
  the test command, and the `tolva operate:log` command that lists the recorded attempts. The single
  `implement` and `improve-fix` edits show nothing new.
- **Recorded on the pull request.** Once the pull request is open, the stage records the result
  as a `recipe/result` on `pull/<n>` at the commit it opened ([run log](../structure/run-log.md#kinds)), so
  Verify reads it without parsing the body. A run that opens no pull request (a failed gate, a
  blocked or declined agent, a replan over the diff budget, a held or stale proposal) records it
  on the work's own subject instead, `issue/<n>` for Build and `repository` for Improve, at the
  commit the recipe started from (`recipeResultOn`).
- **In the Verify report.** For a pull request from `build` or `improve`, Verify reads the latest
  `recipe/result` of the pull request and renders the same lines as a collapsed **Recipe
  evidence** section, paths linked into the commit tolva opened ([report](../stages/verify/report.md#layout)).
  It informs a person and never changes the verdict. The evidence is for the commit tolva opened:
  the recipe is not run again on heads pushed later (by Revise or a person), so once the head
  moves the section is marked stale (`info`) and names both commits.
