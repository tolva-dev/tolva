# `quality` commands

Commands about [quality](../../model/quality.md): measuring aspects, indicators, and signals, and
fixing signals.

## `quality:check` (alias `check`)

Scope `read`. Measures a commit and reports it as the model's tree: aspects, their indicators with
value, high-water mark, drawdown, tolerance, trend, and status, and the signals under each
indicator. It observes and evaluates; it does not decide what to do about the result.

```
tolva check [module|rule..] [--diff <base>] [--artifacts <dir>]
            [--format table|json|sarif] [--fail-on new|breach|any]
```

### How it runs

1. Load configuration layers and collect repository facts.
2. Resolve modules: built-in and repository-local, filtered by `appliesTo`, requirements checked.
   A module whose CI artifact or local tool is missing is skipped, and the reason is listed under
   "Skipped modules" (`modules` in JSON).
3. Run providers once per commit. Providers read files, CI contract artifacts, or run local tools
   ([local tools](../modules.md#local-tools)), whose output is cached by tool, version, and tree
   hash. A provider that fails, such as a tool that timed out, skips the modules using it.
4. Evaluate rules as pure functions over provider output, producing signals.
5. Compute indicator values; read the history store for high-water marks and trend.
6. Print the result.

### Result

```jsonc
{
  "base": "4d5e6f7", // with --diff
  "aspects": [
    {
      "id": "maintainability",
      "weight": "normal",
      "indicators": [
        {
          "id": "maintainability/coverage",
          "direction": "up",
          "value": 58.2,
          "base": 59.0,
          "best": 62.0,
          "tolerance": 5.0,
          "drawdown": 3.8,
          "trend": { "window": 30, "slope": 0.08, "heading": "better" },
          "target": 80,
          "status": "near",
          "baseStatus": "dip", // ok | dip | near | breach
          "signals": [
            {
              "rule": "coverage/gap",
              "target": "lib/bitflyer/order.rb",
              "location": null,
              "severity": "medium",
              "value": { "covered": 41.0, "churn": 18 },
              "fingerprint": "3f9c1e…",
              "fixable": "agent",
              "diff": "new",
            },
          ],
        },
      ],
    },
  ],
  "resolved": [{ "rule": "…", "fingerprint": "…" }], // with --diff
  "modules": [{ "id": "unused", "status": "skipped", "reason": "debride not found" }],
}
```

- Every signal belongs to an indicator. For a rule, the indicator counts its signals; for a metric,
  signals split the gap to its target into fixable pieces, most valuable first.
- `status`: `ok` near the high-water mark, `dip` within tolerance, `near` close to the tolerance,
  `breach` beyond it or with the trend turned the wrong way.
- With `--diff`, signals are `new` or `unchanged` against the base, `resolved` lists those gone, and
  each indicator carries `baseStatus`. Fingerprints exclude line numbers, so moved code is not new.
  Both sides are measured under the base's `.tolva/config.yml`, so a change cannot add plugins,
  rules, or opt-ins to its own check ([Trust](../modules.md#trust)).
- Without history, the current value is the high-water mark and the drawdown is zero.
- Indicator history is read from the `tolva/history` branch; `quality:record` writes it.

### Formats

- **table**: one block per aspect, one line per indicator, and the first five signals under each
  indicator; `--json` has all of them.
- **sarif**: signals only, with `partialFingerprints` from the fingerprint and module, aspect, and
  indicator status in `properties`, for GitHub code scanning and inline annotations.

## `quality:record`

Scope `forge`. Measures `HEAD` and appends each indicator's value to `indicators.jsonl` on the
orphan branch `tolva/history`, then pushes the branch. It refuses a dirty working tree, does
nothing when `HEAD` is already recorded, and `--local` skips the push. It runs on the owner's machine and
downloads the commit's CI artifacts unless `--artifacts` is given; history commits are authored by the
App's bot user when acting as the App, else by `tolva`, and never touch the working tree. The push is
a [write](../../structure/writes.md) as the forge credential, leased on the branch as it was fetched;
without a forge credential it is refused unless `--local` is given.

Before measuring, it records how the forge's recently closed pull requests ended and which merged
ones were reverted since, once each, as `pull/outcome` events
([pull outcomes](../../structure/run-log.md#pull-outcomes)); this runs even when `HEAD` is already
recorded, and needs a forge.

With `--runtime` it also runs the [claim cases](../../stages/verify/runtime.md) of the recorded
commit and the configured smoke checks in a fresh worktree of it, after the repository's runtime
setup, and records one `claim/result` per claim and one `smoke/result` per check on the repository
subject ([run log](../../structure/run-log.md#kinds)) at the recorded commit, which
`operate:features` shows and `feature:promote` reads. Only merged code runs, so the flag itself is
the opt-in and `runtime.local` is not needed. When the commit's values were recorded before, it runs
only the runtime checks, and nothing when the run log already holds the commit's runtime results.
The daemon's record loop passes `--runtime` when the repository's default-branch config sets
`record.runtime: true` and the owner config does not set `runtime.record: false`
([`operate:daemon`](operate.md#operatedaemon)).

```
tolva quality:record [--local] [--artifacts <dir>] [--runtime] [--dry-run]
```

`result`: the commit, whether it was recorded, the recorded values, and with `--runtime`
`runtime`: `recorded` or `already-recorded`. `effects`:
`record-history` and `push`.

## `quality:sbom`

Scope `read`. Converts a license listing of the installed packages into the CycloneDX JSON of the
`tolva-sbom` artifact and prints it. The input is read by the first `tolva-sbom` report format that
recognizes it, as `pnpm licenses list --json`, `cargo metadata --format-version 1`, `pip inspect`, Go
modules with their license files, or the YAML specifications of installed gems;
the gate action runs it for its `licenses` input.

```
tolva quality:sbom <listing> > sbom.cdx.json
```

`result` (with `--json`): the format read, the component count, and how many have a license.

## `quality:fix` (alias `fix`)

Scope `worktree`. Applies the rules' deterministic fixes to the `fixable: deterministic` signals
of the working tree (only the fingerprints given, when any are), then measures again to see which
are gone. Signals that need an agent are left to [`stage:improve`](stage.md#stageimprove-alias-improve).

```
tolva fix [fingerprint..] [--dry-run]
```

`result`: `results`, per signal its `rule`, `fingerprint`, `status` (`fixed`, `unfixable`, or
`failed`, with a `detail`), and `resolved` (fixed and gone on the re-check); the `files` edited; and
the `commands` run. Exit code 0. It never commits or pushes; `stage:improve` does that.

A deterministic fix may ask for an ecosystem command (`pnpm dedupe`, `pnpm update`, `cargo update --precise`) as
well as file edits. The edits are written first, then each distinct command runs once at the root,
in order: no shell, a ten-minute timeout, and the agent environment (no forge credentials). A
command whose tool is not installed is skipped, leaving its signals `unfixable` with the reason; a
failing one marks them `failed`. `result.commands` lists the command lines, and each is a `run`
effect; `--dry-run` runs none.
