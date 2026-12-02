# Metrics engine

`tolva-metrics` measures size and complexity of source files, and finds blocks repeated across them,
with tree-sitter, in one Rust crate at `crates/tolva-metrics`
([#354](https://github.com/tolva-dev/tolva/issues/354)). It replaces the local tools whose only job is
parsing and counting (lizard and jscpd), so these metrics run everywhere without Python, a network
fetch, or a pinned tool on the machine. Rule ids and
fingerprints stay as they are; the engine is one more provider behind the same rules.

## Language tables

The metrics are language-neutral. A language is one table (`src/languages/<language>.rs`) that maps
the node kinds of its grammar to roles:

| Role        | Meaning                                                  | Cyclomatic  | Cognitive                                  |
| ----------- | -------------------------------------------------------- | ----------- | ------------------------------------------ |
| `Function`  | a function measured on its own                           | starts at 1 | starts at 0                                |
| `If`        | a conditional that chains; `else if` in an else position | +1          | +1 + nesting, nests (flat +1 as `else if`) |
| `Branch`    | loop, `catch`, conditional expression                    | +1          | +1 + nesting, nests                        |
| `Structure` | `switch`, `match`, endless `loop`                        | 0           | +1 + nesting, nests                        |
| `Decision`  | `case`, match arm, comprehension clause                  | +1          | 0                                          |
| `ElseIf`    | explicit `elif`, `elsif`                                 | +1          | +1                                         |
| `Else`      | `else` of a conditional                                  | 0           | +1                                         |
| `Nest`      | lambda, closure, block                                   | 0           | nests                                      |
| `Logical`   | binary expression with a listed operator                 | +1          | +1 per run of one operator                 |
| `Default`   | parameter or binding with a default value                | +1          | 0                                          |
| `Comment`   | comment                                                  |             |                                            |
| `DocString` | statement holding only a string (Python)                 |             |                                            |

Two more roles serve [duplicate detection](#duplicates): `String`, a string, template, or regular
expression literal, which is one token, and `Interpolation`, the code inside one, which is tokens of
its own.

A table also lists the logical operators, anonymous tokens with a role (Java's `case`), whether a
function needs a body, and how anonymous functions and methods are named (the variable an arrow
function is assigned to, `Class::method` for Java, `self.method` for Ruby). Adding a language is a
grammar crate in `Cargo.toml`, one table, one entry in `LANGUAGES`, and a golden fixture. The
grammars are pinned exactly, since the tables name their node kinds.

Supported: JavaScript, TypeScript, TSX, Python, Go, Rust, Java, Ruby.

## Metrics

- **File**: `lines`; `code`, rows a non-comment token touches; `comment`, rows with only comments;
  `blank`, the rest.
- **Function**: `start`, `end` (one-based, inclusive), `length` (`end - start + 1`), `params`
  (each name of `a, b int` counts), `cyclomatic` (McCabe, counted as lizard counts it), `cognitive`
  (SonarSource's cognitive complexity without the recursion and labeled-jump increments), and `nloc`.
  `nloc` is the measure `complexity/long-function` reads: the function's first row plus every row
  whose first token is the function's own, so comments, blank lines, and the rows a nested function
  opens are left out. Nested functions are measured on their own and excluded from their parent.

## Duplicates

`tolva-metrics duplicates` finds blocks of equal tokens in two or more places of one language
(TypeScript and TSX are compared apart, as jscpd does).

- **Tokens**: the leaves of the syntax tree, without comments and docstrings. A string literal is
  one token up to its first interpolation, between two, and after the last, as a JavaScript lexer
  splits a template; the interpolations' code is tokens like any other. A token compares by its
  text; with `--abstract-identifiers` every identifier compares alike (a leaf whose kind names an
  identifier, or Ruby's `constant`), and with `--abstract-literals` every literal, so copies with
  renamed variables or other strings and numbers match too. Both are off by default, as jscpd's
  are.
- **Winnowing**: a rolling hash over every `k` consecutive tokens, of which each run of `w`
  consecutive hashes keeps its minimum, with `k + w - 1` = `--min-tokens` (half each). Every run of
  that many tokens two places share then shares a kept hash. The kept hashes of all files of a
  language go into one index.
- **Pairs**: every place a kept hash occurs is paired with the first earlier place (files by path)
  that shares a run of at least `--min-tokens` tokens with it, as jscpd pairs every copy with the
  first it saw, and the run is extended in both directions as far as the tokens stay equal. A run
  within one file ends where its copy begins.
- **Groups**: runs with at least `--min-lines` lines at their first place (last line minus first plus
  one) are grouped by that place and their length: the first location, then each copy.
- **Duplicated lines**: a file's lines inside any location of a group; `percentage` is their sum over
  the lines of every compared file.

Tokenizing is parallel per file, fingerprinting per file, and extending per kept hash; the output is
sorted, so it is the same on every run and any number of threads.

## Command and output

```
tolva-metrics [--root DIR] [--changed FILE|-] [--pretty] [PATH...]
tolva-metrics duplicates [--root DIR] [--min-tokens 50] [--min-lines 5] [--abstract-identifiers]
                         [--abstract-literals] [--pretty] [PATH...]
```

Paths are files or directories relative to `--root` (default `.`); directories are walked honoring
`.gitignore` and hidden files are skipped. `--changed` measures only the listed files (one path per
line, as `git diff --name-only` prints them), skipping deleted and unsupported ones. Files are parsed
in parallel. The JSON on stdout is deterministic: files by path, functions by start line, end line,
then name.

```json
{
  "schema": 1,
  "files": [
    {
      "path": "src/grade.py",
      "language": "python",
      "lines": 45,
      "code": 31,
      "comment": 3,
      "blank": 11,
      "functions": [
        {
          "name": "grade",
          "start": 6,
          "end": 13,
          "length": 8,
          "nloc": 7,
          "params": 2,
          "cyclomatic": 4,
          "cognitive": 5
        }
      ]
    }
  ],
  "totals": { "files": 1, "lines": 45, "code": 31, "comment": 3, "blank": 11, "functions": 1 }
}
```

`schema` is bumped on any incompatible change; fields are only added otherwise. `language` is one of
the table ids above.

`duplicates` reports with a `schema` of its own; groups are ordered by their locations:

```json
{
  "schema": 1,
  "minTokens": 50,
  "minLines": 5,
  "groups": [
    {
      "language": "python",
      "tokens": 83,
      "lines": 8,
      "fragment": "def export(rows, path):\n    \"\"\"Writes the regional summary next to the CSV.\"\"\"\n…",
      "locations": [
        { "path": "export.py", "start": 4, "end": 11 },
        { "path": "report.py", "start": 1, "end": 7 }
      ]
    }
  ],
  "files": [
    { "path": "export.py", "language": "python", "lines": 13, "tokens": 112, "duplicated": 8 },
    { "path": "report.py", "language": "python", "lines": 12, "tokens": 104, "duplicated": 7 }
  ],
  "totals": {
    "files": 2,
    "lines": 25,
    "tokens": 216,
    "duplicated": 15,
    "groups": 1,
    "clones": 1,
    "percentage": 60.0
  }
}
```

`tokens` is what the copies share, `lines` and `fragment` (the lines joined by `\n`, as jscpd's
report has them) are of the first location, and `clones` counts the pairs of a first location and
one copy.

## Parity with lizard

`tests/golden.rs` checks every fixture against its `expected.json`; `tests/parity.rs` checks the
same fixtures against lizard 1.26.1's recorded output (`scripts/record-lizard.sh`), cyclomatic,
`nloc`, end line, and name, listing each deliberate difference. On this repository's `packages/`
(1,436 files, 11,268 functions matched by path, line, and name), cyclomatic agrees for 99.8% of
functions and `nloc` for 95.5% (99.9% within one line); the functions over the default budgets
(cyclomatic 15, 80 lines) are the same set. The deliberate differences:

- Types are not decisions: lizard counts the `?` of optional TypeScript types (`{ [k in K]?: V }`,
  `[A, B?]`).
- A method-level Ruby `rescue` is part of the method and a decision, like `catch`; lizard ends the
  method before it, and ends a method at the `end` of its `case`.
- Rows are attributed by the syntax tree: lizard gives the continuation rows of some expression-bodied
  arrow functions, and some JSX rows, to a different function or to none.
- Anonymous functions are `(anonymous)` in every language; lizard names Go's `anonymous__0`, `__1`.
- Getters are named by their property (`budget`); lizard prefixes `get `.

## Parity with jscpd

`tests/duplicates.rs` checks every directory of `tests/clones` against its `expected.json`;
`tests/duplicates_parity.rs` checks the same fixtures against jscpd 5.4.3's recorded clones
(`scripts/record-jscpd.sh`) at the module's defaults: the same blocks at the same lines in JavaScript,
TypeScript, TSX, Go, Rust, and Java. Token counts differ (jscpd's lexers differ from tree-sitter's
leaves), the lines do not. On this repository's `packages/` at 50 tokens and 5 lines, jscpd reports
86 clones and tolva-metrics 97: 67 at the same lines, so with the same fingerprint, and 79 of jscpd's
86 overlap one of tolva-metrics'. Through the duplicates module (both providers at the scan floor,
then the defaults and the filters of `duplicates/block`), the engine reproduces every one of jscpd's
18 signals on this repository with the same fingerprint and adds 10; with `minTokens: 25` and
`minLines: 3`, 209 of jscpd's 238 signals keep their fingerprint and 221 overlap. The deliberate
differences:

- A block is maximal: it reaches back as far as the tokens stay equal. jscpd starts a block at the
  first window it has not already paired with another file, so near a third copy its blocks start
  later or split, and what it reports above a threshold depends on the floor it scanned at.
- Copies of one block in many files pair with the first copy that shares the whole block; jscpd's
  pairs follow the order it reads windows in, so among many similar files (the ecosystem recipe
  tests here) the pairs differ.
- Comments and docstrings are not tokens. jscpd's generic tokenizer (Python, Go, Rust, Java, Ruby)
  counts a comment, and a docstring is a string to it, so its blocks stop there.
- The code of a string's interpolations is tokens of its own (Python f-strings, Ruby `#{}`), where
  jscpd's generic tokenizer reads the string as one token.
- jscpd keeps a block when its last line minus its first is at least `--min-lines`; tolva-metrics
  counts lines, so `--min-lines 5` is jscpd's 4.
- `duplicated` counts each line once, over every location; jscpd's `duplicatedLines` sums the lines
  of the first location of every clone.

## Performance

On a 13th Gen Core i9-13900 (32 threads), measuring `packages/` (93k lines) takes 0.08 s, or 0.85 s
on one thread; lizard 1.26.1 takes 5.0 s, or 0.86 s with `-t 32`. A two-file `--changed` run is
under 10 ms. Finding the duplicates of `packages/` (730k tokens) at the scan floor of 25 tokens takes
0.08 s, or 0.6 s on one thread; jscpd 5.4.3's binary takes 0.12 s (0.6 s through `npx`). The release
binary with all grammars is about 11 MB.

## In tolva

The engine is one provider, `tolva-metrics` (`codeMetrics` in `@tolva/plugin`, next to
`sourceFiles`, since two check plugins read it and plugins never import each other). It runs the
binary as a [local tool](../interfaces/modules.md#local-tools), `tolva-metrics --root {root}` over
the checkout of the commit, and returns the files of the report; an unknown `schema` fails the
provider instead of reading as an empty repository.

- **complexity**: `complexity/complex-function` and `complexity/long-function` read the engine's
  functions mapped to the existing `FunctionMetrics` (`nloc` → `nloc`, `cyclomatic` → `ccn`,
  `params` → `parameters`, `start`/`end` → `startLine`/`endLine`), with the same ids, messages, and
  `[path, name]` fingerprint keys. lizard is the engine's fallback (`fallbackFor`): it runs, or is
  fetched, only when the engine cannot run. The plugin's parity test runs the module over the
  slice 1 fixtures with each provider and expects the same functions, signals, and fingerprints,
  except the differences listed above.
- **metrics**: `metrics/long-files` takes a file's `lines` from the engine where it measured the
  file and counts the rest itself (the counts agree; other languages keep working), same
  fingerprints.
- **duplicates**: `duplicates/block` reads the engine's groups (`tolva-metrics duplicates` at the
  scan floor jscpd runs at, 25 tokens and 3 lines), each the pairs of its first location with every
  copy, with the same id, message, thresholds, filters, and `[first path, second path, fragment]`
  fingerprint keys. jscpd is the fallback (`fallbackFor`), and the engine applies only where it has
  a table for every language the repository has (shell and Semgrep rules aside), so a repository
  in another language keeps jscpd. The plugin's parity test runs the module over the engine's
  duplicate fixtures with each provider and expects the same signals and fingerprints, except the
  differences listed above.
- **Raw values**: informational value metrics fed by the engine alone, over non-test,
  non-generated files of the languages it supports. Without the engine they have no value, so
  switching providers never moves them. They are recorded and charted, never judged
  ([measurements](../interfaces/modules.md#measurements)).

| Indicator                     | Value                                                      |
| ----------------------------- | ---------------------------------------------------------- |
| `complexity/cyclomatic-total` | Cyclomatic complexity summed over functions                |
| `complexity/cyclomatic-max`   | The highest cyclomatic complexity of one                   |
| `complexity/cognitive-total`  | Cognitive complexity summed over functions                 |
| `duplicates/lines`            | Lines inside a block `duplicates/block` reports, once each |
| `duplicates/ratio`            | Those lines over every line, in percent                    |
| `metrics/code-lines`          | Lines of code (`code`), without comments                   |
| `metrics/files`               | Files the engine measured                                  |

### Getting the binary

Until the npm packages of slice 4, the engine is an installed binary only: `launcher: 'binary'`,
pinned to the crate's version (`builtFrom: crates/tolva-metrics`; a unit test and the weekly tool
pins check compare them). tolva runs it when `tolva-metrics --version` on the PATH names that
version, and never builds or fetches it, with or without `tools.fetch`; PATH entries inside the
repository under review are dropped as for every tool, so a pull request cannot supply the binary.
Install it with `cargo install --locked --path crates/tolva-metrics` from a tolva checkout. CI builds
it (`cargo build --locked --release -p tolva-metrics`) and installs it to `$RUNNER_TEMP/bin` before
`quality:check`, so tolva measures itself with it. The verify job runs the action, which does not
have the binary yet, and measures complexity as before; a pinned GitHub release asset per platform
is the next step, which the action and other repositories can install, before the npm packages.

### Verify and `--changed`

Verify measures the base and the head trees in full and diffs the reports: new signals by
fingerprint, and indicator values (signal counts and totals) against the history. A run over only
the changed files would make the totals and counts partial, and a full run is cheap (0.1 s for
this repository, cached per tree), so Verify does not pass `--changed`. It is for a caller that
measures one change on its own, such as re-checking an agent's fix, once the tool runner can pass
the changed paths.

## Licenses

`deny.toml` lets CI's `cargo deny check licenses bans sources` accept only licenses that
`modules.licenses.allow` in `.tolva/config.yml` also allows, and only crates.io as a source. The
grammars are MIT.

## Plan

1. **Engine** (done): the crate, golden and parity tests, and a CI job for formatting,
   clippy, tests, and `cargo deny`.
2. **Complexity provider** (done, [In tolva](#in-tolva)): a `tolva-metrics` provider in `packages/plugins/checks/complexity` that
   produces the existing `FunctionMetrics` (`nloc` → `nloc`, `cyclomatic` → `ccn`, `params` →
   `parameters`, `start`/`end` → `startLine`/`endLine`), so `complexity/complex-function` and
   `complexity/long-function` keep their ids, messages, and `[path, name]` fingerprint keys. The
   module prefers the engine and falls back to lizard while the engine is missing; parity is gated by
   running both over fixtures in the plugin's tests. The engine's raw values also become indicators:
   cognitive complexity per function and file size, which lets `metrics/long-files` read `lines`
   instead of counting itself. Verify runs it over both trees in full rather than with `--changed`
   (see above).
3. **Duplicates** (done, [Duplicates](#duplicates)): tree-sitter tokens with a rolling hash
   (winnowing), token and line thresholds, and cross-file matches, behind `duplicates/block` in place
   of jscpd, which stays the fallback, and the raw values `duplicates/lines` and `duplicates/ratio`.
4. **Distribution**: a napi-rs addon published as per-platform optional npm packages (Linux x64 and
   arm64, macOS, Windows) and a WASM build as the universal fallback, so `npx tolva` needs no Rust
   toolchain. External tools stay as the fallback until the engine has shipped there.
