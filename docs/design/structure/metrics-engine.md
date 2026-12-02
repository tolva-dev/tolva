# Metrics engine

`tolva-metrics` measures size and complexity of source files with tree-sitter, in one Rust crate at
`crates/tolva-metrics` ([#354](https://github.com/tolva-dev/tolva/issues/354)). It is meant to replace
the local tools whose only job is parsing and counting (lizard today, jscpd later), so these metrics
run everywhere without Python, a network fetch, or a pinned tool on the machine. Rule ids and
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

## Command and output

```
tolva-metrics [--root DIR] [--changed FILE|-] [--pretty] [PATH...]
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

## Performance

On a 13th Gen Core i9-13900 (32 threads), measuring `packages/` (93k lines) takes 0.08 s, or 0.85 s
on one thread; lizard 1.26.1 takes 5.0 s, or 0.86 s with `-t 32`. A two-file `--changed` run is
under 10 ms. The release binary with all grammars is about 11 MB.

## Licenses

`deny.toml` lets CI's `cargo deny check licenses bans sources` accept only licenses that
`modules.licenses.allow` in `.tolva/config.yml` also allows, and only crates.io as a source. The
grammars are MIT.

## Plan

1. **Engine** (this slice): the crate, golden and parity tests, and a CI job for formatting,
   clippy, tests, and `cargo deny`.
2. **Complexity provider**: a `tolva-metrics` provider in `packages/plugins/checks/complexity` that
   produces the existing `FunctionMetrics` (`nloc` → `nloc`, `cyclomatic` → `ccn`, `params` →
   `parameters`, `start`/`end` → `startLine`/`endLine`), so `complexity/complex-function` and
   `complexity/long-function` keep their ids, messages, and `[path, name]` fingerprint keys. The
   module prefers the engine and falls back to lizard while the engine is missing; parity is gated by
   running both over fixtures in the plugin's tests. The engine's raw values also become indicators:
   cognitive complexity per function and file size, which lets `metrics/long-files` read `lines`
   instead of counting itself. Verify runs it with `--changed` for the files a pull request touches.
3. **Duplicates**: tree-sitter tokens with a rolling hash (winnowing), a token-count threshold, and
   cross-file matches, behind the existing `duplicates/*` rules in place of jscpd.
4. **Distribution**: a napi-rs addon published as per-platform optional npm packages (Linux x64 and
   arm64, macOS, Windows) and a WASM build as the universal fallback, so `npx tolva` needs no Rust
   toolchain. External tools stay as the fallback until the engine has shipped there.
