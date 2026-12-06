# Metrics engine

`tolva-metrics` measures size, complexity, and documentation of source files, finds blocks
repeated across them, builds the import graph between them, reads their API signatures and entry points, and reads
hotspots from the git history, with tree-sitter and gitoxide, in one Rust crate at `crates/tolva-metrics`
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
its own. `Operand` and `Operator` override the [Halstead](#halstead) default for a leaf (Rust's
anonymous `true` and `false` are operands).

A table also lists the logical operators, anonymous tokens with a role (Java's `case`), whether a
function needs a body, how anonymous functions and methods are named (the variable an arrow
function is assigned to, `Class::method` for Java, `self.method` for Ruby), and which functions are
exported and how they are documented ([documentation](#documentation)), and how it imports
([import graph](#import-graph)). [Assertions](#assertions) and [smells](#smells) have tables of
their own beside it. Adding a language is a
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
- **Nesting**: `nesting`, the deepest `If`, `Branch`, or `Structure` of the function, counting
  itself, under the nesting cognitive complexity uses: an `else if` sits as deep as its `if`, and a
  `Nest` (a Ruby block, a Python lambda) deepens what it holds. 0 without any.
- **Halstead**: see [below](#halstead).
- **Maintainability**: `maintainability`, the maintainability index normalized to 0–100 as Visual
  Studio scales the SEI formula, higher is easier to maintain:
  `max(0, (171 − 5.2 ln V − 0.23 G − 16.2 ln L) × 100 / 171)` with Halstead volume `V`, cyclomatic
  complexity `G`, and `nloc` `L`; `ln` of a value under 1 counts as 0. It has no comment term.
- **Documentation**: `exported` and `documented` per function, `commentDensity` per file (`comment`
  over `comment + code`, in percent), and `exported` and `documented` (exported and documented)
  functions in the totals; see [below](#documentation).
- **Assertions**: `assertions` per file, the assertion statements and calls of test frameworks;
  see [below](#assertions). The field is left out of a file without any.
- **Smells and test cases**: `smells` per file, the code smells and security-sensitive patterns
  outside test cases, each with its `kind`, `line`, enclosing `function`, and a `name` or `value`;
  and `tests`, the test cases of test frameworks with their assertions, skips, focus, sleeps, and
  conditionals; see [below](#smells). Both are left out of a file without any.

Floating-point values are rounded to two decimals.

### Halstead

`halstead` holds the counts of a function's tokens, nested functions and comments excluded:
`distinctOperators` (n1), `distinctOperands` (n2), `operators` (N1), `operands` (N2), and from them
`vocabulary` (n = n1 + n2), `length` (N = N1 + N2), `volume` (N × log2 n), `difficulty`
(n1 / 2 × N2 / n2, 0 without operands), and `effort` (difficulty × volume). Tokens are the leaves of
the syntax tree, distinct by their text: a named leaf (an identifier, a number, `true`, `self`) is an
operand, an anonymous leaf (a keyword, an operator, punctuation) an operator, and a `String` node is
one operand, interpolations and all. Closing tokens (`)`, `]`, `}`, Ruby's `end`) are not
counted, as their opening token already is. A table's `Operand` and `Operator` roles override the
default. The counts are comparable within a language more than across languages, whose grammars
split code into different leaves.

### Documentation

A function nested in another is never exported. Otherwise each table says:

| Language                    | Exported                                                                                                                                                       | Documented by                                                 |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| JavaScript, TypeScript, TSX | inside an `export` statement, through declarators and class bodies, or a top-level declaration named in `export { … }`; not `private`, `protected`, or `#name` | a `/**` comment right before the declaration, past decorators |
| Python                      | a name without a leading `_`                                                                                                                                   | a docstring                                                   |
| Go                          | a capitalized name                                                                                                                                             | any comment right before it                                   |
| Rust                        | `pub` (not `pub(crate)` or `pub(super)`)                                                                                                                       | a `///` or `/**` comment right before it, past attributes     |
| Java                        | a `public` modifier                                                                                                                                            | a `/**` comment right before it                               |
| Ruby                        | not after a bare `private` or `protected` in its body (until `public`), and not `private def`                                                                  | any comment right before it                                   |

"Right before" means the comment ends on the line before the declaration or the attribute that opens
it, with no blank line between.

### Assertions

Assertions are counted in every file; tolva reads them in test files only. Each language has a table
of its own in `src/assertions/tables.rs`, beside its language table rather than in it: statements
that assert on their own, and call kinds whose callee is matched. A call counts when its callee, the
text before its arguments (`::` read as `.`, a macro's `!` dropped), is a plain path of names and
matches one of the patterns, where `*` stands for any run. A path with a call, block, or literal in
it is not plain, so `expect(a).toBe(b)` counts once, for `expect`.

| Language                    | Statements | Callee patterns                                                                                                |
| --------------------------- | ---------- | -------------------------------------------------------------------------------------------------------------- |
| JavaScript, TypeScript, TSX | —          | `expect`, `expectTypeOf`, `assert`, `assert.*`, `*.assert.*`, `*.should.*`, AVA, tap, and `node:test` `t.is` … |
| Python                      | `assert`   | `assert*`, `*.assert*`, `self.fail`, `pytest.raises`, `pytest.warns`, `pytest.fail`                            |
| Go                          | —          | `t.Error*`, `t.Fatal*`, `t.Fail*` (and `b.`), `assert.*`, `require.*`, `Expect`, `Ω`, `g.Expect`               |
| Rust                        | —          | the macros `assert`, `assert_*`, `debug_assert*`, `prop_assert*`, `*.assert*`                                  |
| Java                        | `assert`   | `assert*`, `*.assert*`, `fail`, `*.fail`, `verify`, `*.verify`                                                 |
| Ruby                        | —          | `expect`, `is_expected.*`, `*.should`, `*.should_not`, `assert*`, `refute*`, `*.must_*`, `*.wont_*`            |

`tests/assertions.rs` checks one snippet per language, with calls that must not count beside those
that must.

### Smells

Smells are found with tables of their own in `src/smells/tables/`, one per language beside its
language table ([#400](https://github.com/tolva-dev/tolva/issues/400)). Each is a pattern of the
syntax tree that holds whatever the code means, so the rules lean towards missing a smell rather
than reporting one that is not there. Code inside a test case and inside a Rust `#[cfg(test)]`
module is left out, so a test's numbers and helpers never count as product code. `function` is the
nearest named function around the smell (a smell of a function itself, `flag-param` and
`unused-private`, names that function), as the file's `functions` name it, and none at the top
level.

| Kind             | Found                                                                                                                                                                                         | `name` or `value` |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| `empty-catch`    | an exception handler with no statement (Python's `pass` alone) and no comment                                                                                                                 |                   |
| `catch-all`      | a non-empty handler of every exception (`except:`, `except Exception`, `catch (Exception e)`, `catch (Throwable t)`, `rescue Exception`) that neither throws again nor calls a logger         |                   |
| `magic-number`   | a decimal number literal in a function other than 0, 1, 2, 10, 100, and 1000, unless it is the whole value of a declaration, assignment, keyword argument, default, object key, or case label | the literal       |
| `long-condition` | a condition of four or more operands joined by `&&`, `\|\|`, `and`, `or`, through parentheses                                                                                                 | operands          |
| `large-switch`   | a `switch`, `match`, `select`, or `case` of ten or more arms                                                                                                                                  | arms              |
| `deep-callback`  | an anonymous function, closure, lambda, or block three deep within others, up to the nearest named function; reported once at depth three                                                     | the deepest depth |
| `flag-param`     | a positional parameter typed as a boolean or defaulting to `true` or `false`; keyword-only parameters, destructured options, and setters (`setX`, `set_x`) left out                           | the parameter     |
| `unused-private` | a function only its file can call whose name is written nowhere else in the file: an identifier, a symbol, or an identifier-like string                                                       |                   |
| `dynamic-eval`   | a call that runs code or a shell command whose argument is not a literal string                                                                                                               | the callee        |
| `dynamic-import` | a call that loads a module whose name is not a literal string                                                                                                                                 | the callee        |

Hexadecimal, octal, and binary literals spell bit patterns and are never magic. A literal string
has no interpolation: a template with `${…}`, an f-string with a field, or a Ruby string with `#{…}`
is dynamic.

| Language                    | Handlers, catch-all                                                    | Private functions                                                                                                       | Dynamic code and commands                                                                                                                                  | Dynamic imports                         |
| --------------------------- | ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| JavaScript, TypeScript, TSX | `catch`; none is a catch-all, every `catch` catches all                | top-level declarations that are not exported, `private` and `#` methods                                                 | `eval`, `new Function` (last argument), `child_process.exec`/`execSync`, `execSync`, `vm.runIn*`                                                           | `require`, `import()`                   |
| Python                      | `except`; bare, `Exception`, `BaseException`                           | `_name` (not `__dunder__`) at the top level or in a class, undecorated                                                  | `eval`, `exec`, `os.system`, `os.popen`, `subprocess.*` with `shell=True`                                                                                  | `importlib.import_module`, `__import__` |
| Go                          | none                                                                   | none: unexported functions are shared by a package's files                                                              | `exec.Command`, `exec.CommandContext` with a literal shell (`sh`, `bash`, ...) and a dynamic argument after it                                             | `plugin.Open`                           |
| Rust                        | none                                                                   | no visibility, at a module's top level or in an inherent `impl`, without attributes; not in files that declare `mod a;` | none                                                                                                                                                       | none                                    |
| Java                        | `catch`; `Exception`, `Throwable`                                      | `private` methods without annotations, serialization hooks left out                                                     | `Runtime.getRuntime().exec`, `new ProcessBuilder` with a literal shell                                                                                     | `Class.forName`                         |
| Ruby                        | `rescue`; `rescue Exception` (a bare one catches `StandardError` only) | methods after `private` or `protected`, outside other methods; `initialize` and `method_missing` left out               | `eval`, `instance_eval`/`class_eval`/`module_eval` with a string, `system`/`exec`/`spawn` with one argument, `IO.popen`, `Open3.*`, interpolated backticks | `require`, `require_relative`, `load`   |

Limits, by design: the engine reads one file, so it sees no types and no other files. A
`flag-param` of an untyped parameter (JavaScript, untyped Python) is found only by its default; a
private function reached only through reflection (`send(:name)` is seen, `getattr(self, name)` is
not) reads as unused; an `eval` reached through an alias is not seen; and Go's empty `if err != nil
{}` is no handler.

### Test cases

A test case is a call with a block, or a function marked or named as one:

| Language                    | Test cases                                                                                                          | Skipped                                                                                             | Focused                                               | Sleeps                                               |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------- | ---------------------------------------------------- |
| JavaScript, TypeScript, TSX | `it`, `test`, and their `.each`, `.skip`, `.only`, `.todo` forms, `xit`, `fit`, with a function                     | `.skip`, `.todo`, `xit`, `xtest`, inside `describe.skip` or `xdescribe`, `this.skip()`              | `.only`, `fit`, inside `fdescribe` or `describe.only` | `setTimeout`, `sleep`, `*.sleep`, `*.waitForTimeout` |
| Python                      | functions named `test*`, not `@pytest.fixture`                                                                      | a decorator naming `skip` (`@pytest.mark.skip`, `@unittest.skipIf`), `pytest.skip`, `self.skipTest` | none                                                  | `time.sleep`, `asyncio.sleep`, `sleep`               |
| Go                          | `func TestX(t *testing.T)`                                                                                          | `t.Skip*`                                                                                           | none                                                  | `time.Sleep`                                         |
| Rust                        | functions marked `#[test]`, `#[tokio::test]`, `#[rstest]`, `#[test_case]`                                           | `#[ignore]`                                                                                         | none                                                  | `thread::sleep`, `tokio::time::sleep`, `sleep`       |
| Java                        | methods annotated `@Test`, `@ParameterizedTest`, `@RepeatedTest`, `@TestFactory`, `@TestTemplate`                   | `@Disabled`, `@Ignore`                                                                              | none                                                  | `Thread.sleep`, `TimeUnit.*.sleep`                   |
| Ruby                        | `it`, `specify`, `example`, `scenario`, `its` with a block, and their `x` and `f` forms; Minitest's `test_` methods | `xit`, `skip`, `pending`, no block, inside `xdescribe` or `xcontext`, a `skip` in the body          | `fit`, `focus`, inside `fdescribe` or `fcontext`      | `sleep`                                              |

Each test case has its `name` (the descriptions of its suites and its own joined by `>`, or its
function's name), `start` and `end` lines, `assertions` (as [assertions](#assertions) counts them
in its block; Rust's `#[should_panic]` counts as one), `skipped`, `focused`, `sleeps` (calls that
sleep), and `conditionals` (`if`, `switch`, and `match` in its block; none for Go, whose tests
assert with `if`). A test case that asserts through a helper it calls has no assertions of its
own. `tests/smells.rs` checks every directory of `tests/smells/fixtures` against its
`expected.json`, reading a copy where the JavaScript and TypeScript sources, stored as
`<name>.fixture`, have their real names.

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

## Import graph

`tolva-metrics graph` reads what each file imports and resolves it to a file of the repository or
an external package ([#367](https://github.com/tolva-dev/tolva/issues/367)). A language table's
`imports` entry lists the node kinds that import, how each names its target, and the resolver of
its ecosystem:

| Language                    | Imports read                                                                              | Resolved to a file of the repository                                                                                                                                                                                                                                                                                                                                                                                                     | External, by                 |
| --------------------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| JavaScript, TypeScript, TSX | `import … from`, `export … from`, `require('…')`, `import('…')`; type-only imports marked | a relative path as written, with an extension, as the `.ts` behind a `.js`, or a directory's `index`; the `paths` of the nearest `tsconfig.json` (following `extends`); a workspace package by its `package.json` `name`, through `exports`, `types`, `module`, `main`, then `src/index`                                                                                                                                                 | package name (`@scope/name`) |
| Python                      | `import a.b`, `from m import a, b`; under `if TYPE_CHECKING:` marked type-only            | relative imports from the file's package; absolute ones by dotted name from the outermost package (directories with `__init__.py`), the root, or `src`; `from m import a` prefers the submodule `m.a`                                                                                                                                                                                                                                    | top-level module             |
| Go                          | import specs                                                                              | under the `module` path of a `go.mod`: every non-test file of the package directory                                                                                                                                                                                                                                                                                                                                                      | import path                  |
| Rust                        | `mod a;`, `use` paths with lists expanded, `crate::`/`self::`/`super::` paths in code     | `mod a;` by the module file rules (`a.rs`, `a/mod.rs`); `use` through `crate`, `self`, `super` (an inline `mod tests { … }` is part of its file), a child module, or a workspace crate by its `Cargo.toml` name, to the longest prefix that is a module file, and on through the module's named re-export of the next item (`pub use cart::Cart;`) to the module defining it; a path in code the same way, except to an enclosing module | crate name                   |
| Java                        | `import a.b.C`, `import a.b.*`, `import static`, names of same-package classes in code    | the file of a class by its `package` and file name (an outer class for a nested or static member); every file of a package for `*`; a type or receiver name in code that is a class of the file's own package, unless a single-type import names another class by it                                                                                                                                                                     | package                      |
| Ruby                        | `require_relative`, `require`                                                             | `require_relative` from the file's directory; `require` of a file under a `lib` directory                                                                                                                                                                                                                                                                                                                                                | first path segment           |

Manifests (`package.json`, `tsconfig*.json`, `go.mod`, `Cargo.toml`) are read from the whole root,
honoring `.gitignore` and skipping `node_modules`. A relative import that names no file the graph
reads (a stylesheet, a JSON file, a missing file) is `unresolved`, neither an edge nor external. A
file importing itself is no edge. Go files of one package reach each other without an edge.

Some dependencies are written in code rather than in an import
([#379](https://github.com/tolva-dev/tolva/issues/379)). A Rust path through `crate`, `self`, or
`super` (`crate::a::f()`, `super::x::T`), outermost only and outside `use` declarations and
visibility (`pub(in crate::a)`), resolves like a `use` path; one that lands on an enclosing module
of the file (the crate root, a parent `mod.rs`) is no edge, since that module declares the file
and a child naming its parent's items is the module tree, not a dependency. In Java, every type
name (`Price` in a declaration, `new Price()`, `extends Price`) and the plain receiver of a call
or field access (`Price.of(…)`) that is a class of the file's own package is an edge. Neither is
ever external or unresolved.

**Type-only imports** need no module at run time: TypeScript's `import type`, `export type … from`,
and an import or export whose every binding is marked `type` (`import { type A, type B }`; not
`import A, { type B }` or a side-effect `import './a'`), and Python imports inside the
consequence of `if TYPE_CHECKING:` or `if typing.TYPE_CHECKING:` (not its `else`). They stay
edges, listed again in the file's `typeOnly`; a target that is also imported at run time is not
type-only. The language table says how its imports are marked (`TypeOnly::Keyword`,
`TypeOnly::Guard`).

- **Per file**: `fanIn`, the files importing it (afferent coupling); `fanOut`, the files it imports
  (efferent coupling); `instability`, `fanOut / (fanIn + fanOut)` (0 without either); its
  `imports` and `external` packages; `typeOnly`, the imports it needs only for type checking;
  and its exported API surface, `exportedCount` and the sorted distinct names of its `exported`
  functions, as [documentation](#documentation) marks them. Coupling counts every edge.
- **Per directory**, the files directly in it as one package: `afferent` (Ca), the files outside it
  importing one of its files; `efferent` (Ce), its files importing one outside it; `instability`,
  `Ce / (Ca + Ce)`; and `exportedCount`.
- **Cycles**: every strongly connected set of two or more files (each reaches every other through
  imports), with its members sorted and an `id`, the FNV-1a hash of the members joined by newlines,
  so the id is stable while the members are. `runtimeCycles` are the same over the edges without
  the type-only ones: a cycle only type-only imports close is in `cycles` alone, and one that
  remains has the same members and id in both.
- **External**: each external package with the number of files importing it.
- **Classes**: the CK metrics (Chidamber and Kemerer) of every named class of Java, JavaScript,
  TypeScript, Python, and Ruby, as the language table's `classes` entry declares them:
  - `methods`: the methods in its body outside nested methods and classes, constructors and
    class methods included;
  - `wmc`, weighted methods per class: their cyclomatic complexity summed, as the
    [metrics](#metrics) measure each;
  - `dit`, depth of inheritance: 0 without a superclass, else 1 plus the parent's `dit` when the
    parent is a class of the repository (in the same file, else the only one by that name in the
    ecosystem), and 1 for a parent from outside it or of an ambiguous name; only the first
    superclass counts (Python's other bases, interfaces, and mixins do not);
  - `noc`, number of children: the classes whose parent it is;
  - `lcom4`: how many groups its methods fall into, two methods linked when they use one member,
    a method's own name included, so a call links too. Members are used through the instance
    (`this.x`, `self.m()`), as an instance variable (Ruby's `@x`), or by a bare name the class
    declares as a method or field (Java's `x` for `this.x`, Ruby's call `m`). 1 is cohesive; 0
    without methods. Inherited members are not seen.

## API surface

`tolva-metrics api` reads the signature of every named function and method outside other functions
([#401](https://github.com/tolva-dev/tolva/issues/401)), so tolva can diff the exported API of two
revisions ([API](../stages/verify/static.md#api)). Whether one is exported is what
[documentation](#documentation) says; the rest is a table per language in `src/api/tables.rs`,
keyed by language id like the assertion patterns, read by `src/api/`:

- **`name`**: the function's name as the metrics name it, qualified by the declarations around it
  outermost first and joined by `.`: classes, interfaces, enums, and records (Java), classes and
  namespaces (JavaScript, TypeScript), classes (Python), classes and modules (Ruby), `impl` types,
  traits, and inline modules (Rust), and the receiver's type without pointer or generic arguments
  (Go's `(s *Store) Get` is `Store.Get`). `kind` is `method` with any of them, else `function`.
  Anonymous functions are left out.
- **`params`**: one per declared name (Go's `a, b int` is two), each with its `name` or pattern as
  written without `...`, `*`, `**`, or `&` (empty for Go's unnamed `int`), its `type` as written
  without the annotation's `:` and with whitespace runs as one space, `optional` (a default value,
  TypeScript's `a?: T`, Python's `b=1`, Ruby's `b = 1`, `k: 1`, and `&block`), and `rest` (`...rest`,
  `*args`, `**kwargs`, `...T`, `String...`, Ruby's splats). Destructuring patterns are named by
  their text; Python's `self` and Rust's `self` are parameters like any other.
- **`returns`**: the declared return type as written (TypeScript, Python, Rust, Go, Java).
- **`visibility`**: the visibility as written, where the language writes one: Rust's
  `visibility_modifier` (`pub`, `pub(crate)`), TypeScript's accessibility modifier, and the first
  of `public`, `protected`, `private` in Java's modifiers; left out when none is written.
- **`exported`**: whether it is part of the public interface, so a function that is still declared
  but no longer exported tells a visibility reduction apart from a removal.
- **`reexports`** per file: the files of the repository it exports again to its importers, resolved
  like the [import graph](#import-graph): Rust's `pub use` and `pub mod` (the `reexport` modifier of
  its table), JavaScript's `export … from` (the statement's `export` token), and every import of a
  Python `__init__.py`. tolva follows them from the ecosystems' entry points to tell the public
  API apart.
- **`reexported`** per file: the names it exports again, each with the `line` of its statement,
  so dropping one tells as a removal: JavaScript's `export { a, b as c } from` (`a`, `c`) and
  `export * as ns from` (`ns`), a top-level Rust `pub use` (the last segment of each path or its
  alias, `self` as its module) and `pub mod a;` (`a`), and a Python `__init__.py`'s
  `from … import` names outside functions and classes (the alias where one is written). A glob
  (`export * from`, `pub use a::*`, `from a import *`) is `*`, as its names are unknown.

Files are read in parallel and sorted by path, signatures by line, then name; files without a
signature or a re-export are left out. A file of a supported language the engine cannot read, or
that parses only with syntax errors (a grammar behind the language), is listed by path in the
top-level **`unmeasured`**: its signatures are incomplete, so tolva compares nothing in it rather
than read a lost export as removed. A file that parsed with errors still reports what was read of
it, so its re-exports keep the files behind it public. Errors the engine knows a grammar to report
on valid code, and to recover around, are tolerated: the `type` of TypeScript's
`export type * from` and `export type * as ns from`, which tree-sitter-typescript wraps alone in
an error node while it reads the glob and the source, so such a file is measured and the
statement is a re-export like `export * from`.

## Behavior

`tolva-metrics behavior` (0.15.0) reads what a file lets the outside call, and the names of its test
cases, so tolva can tell what a change adds when it compares two revisions: the gains of the
[trade-off](../stages/verify/tradeoff.md#gains) ([#483](https://github.com/tolva-dev/tolva/issues/483)).
Each language has one tree-sitter query in `src/behavior/tables/`, read by `src/behavior/`. A pattern
belongs to a family, `cli` or `http`, and its entries count only in a file that imports one of the
family's modules, the first one imported naming the `framework`; so `client.get('/users', config)`
of an axios file is no route, and a file that receives a parser without importing `argparse` declares
no flag the engine sees.

| Language                    | Commands                                                                                                                                                                     | Flags                                                                                                                                                                | Routes                                                                                                                                           | Modules                                              |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------- |
| JavaScript, TypeScript, TSX | `x.command('serve [port]')`, `new Command('name')`                                                                                                                           | `x.option('-f, --force')`, `x.requiredOption(…)`, `new Option(…)`; yargs' bare `option('verbose')`                                                                   | `x.get('/path', handler)` and `post`, `put`, `patch`, `delete`, `options`, `head`, `all`, with a path and a handler                              | commander, yargs; express, fastify, hono, koa-router |
| Python                      | `@x.command()` and `@x.group()` (the name given, else the function's with `_` as `-`), `subparsers.add_parser('name')`                                                       | `add_argument('-f', '--force')`, `@click.option(…)`, `typer.Option(…, '--force')`; positional ones left out                                                          | `@x.get('/path')` and the other methods, `@x.route('/path', methods=[…])` (`GET` without), `@x.api_route(…)`                                     | click, typer, argparse; fastapi, flask               |
| Go                          | `&cobra.Command{Use: "serve [flags]"}`, `flag.NewFlagSet("name", …)`                                                                                                         | `cmd.Flags().StringVarP(&v, "name", …)` and every defining method of `Flags()`, `PersistentFlags()`; `flag.String("name", …)` as `-name`, `pflag.String` as `--name` | `x.HandleFunc("/path", h)`, `Handle`, chi's `Get` …, gin's `GET` …, `Any`, `Method("GET", "/path", h)`; Go 1.22's `"GET /path"` names its method | cobra, pflag, flag; chi, gin, echo, net/http         |
| Rust                        | variants of an enum deriving clap's `Subcommand` in kebab case (`#[command(name = "…")]` renames; `flatten`, `skip`, `external_subcommand` left out), `Command::new("name")` | fields of a struct deriving `Parser` or `Args` (or of a `Subcommand` variant) with `long` (`--field-name`, or `long = "…"`) or only `short`; `.long("name")`         | `.route("/path", get(list).post(create))` (axum, and actix-web's `web::get()`), `#[get("/path")]` and the other methods                          | clap; axum, actix-web, rocket                        |

A route is `METHOD /path`, one per method (`ANY` where none is named: `app.all`, `HandleFunc`
without a Go 1.22 method), the path as written, so a route mounted under a prefix (`r.Route`,
`app.use('/api', router)`, `.nest`) reads without it. A path not starting with `/` (`*`, a URL) is no
route. Flags are the long form when written, else the short one. Java and Ruby have no query yet.

Each file also lists its **`tests`**, the test cases the [smells](#test-cases) read, by `name` and
first `line`; tolva keeps the tests of every file and the entry points of product files only, as a
test's routes are fixtures. Files are read in parallel and sorted by path, entries by line, then
kind and name. Unreadable files and files with syntax errors are listed in **`unmeasured`**, as
`api` lists them, and tolva compares nothing in them.

The report has a `schema` of its own. `tests/behavior.rs` checks every file of `tests/behavior/<language>`
against its directory's `expected.json`: real code from the projects and commits each file's first
line names (express, fastify, commander, yargs, hono, FastAPI, Flask, click, typer, CPython's
`json.tool`, cobra-cli, gofmt, chi, gin, `golang/example`, clap, axum, actix-web), the JavaScript
and TypeScript stored as `<name>.fixture`, beside cases that must not count.

```json
{
  "schema": 1,
  "files": [
    {
      "path": "src/main.rs",
      "language": "rust",
      "entries": [{ "line": 27, "kind": "command", "name": "behavior", "framework": "clap" }],
      "tests": [{ "name": "parses_flags", "line": 240 }]
    }
  ]
}
```

## History

`tolva-metrics history` reads the git history with [gitoxide](https://github.com/GitoxideLabs/gitoxide)
(`gix`, pinned exactly), in-process: no `git` binary, hooks, filters, or anything else of the
repository runs, and the repository is opened isolated from the system, global, and environment
configuration ([#366](https://github.com/tolva-dev/tolva/issues/366)).

- **Window**: the non-merge ancestors of `--rev` (default `HEAD`) whose committer time is at most
  `--since` days (default 180) before the commit time of `--rev` itself, walked newest first with
  that cutoff. The window is anchored at the commit, never at the clock, so a report is the same for
  a given commit and window on every machine and day. A shallow clone sees only the commits it has.
- **Changes**: each commit's tree against its first parent's (a root commit's against the empty
  tree), blobs only, without rename tracking; a renamed file starts over under its new path. Lines
  added and removed are a histogram line diff of the two blobs, as `git log --numstat` counts them,
  and 0 for binary content (a NUL byte in the first 8000 bytes). Only files that exist at `--rev` are
  reported.
- **Per file**: `commits`, `added`, `removed`, `firstCommit` and `lastCommit` (commit times, in
  seconds, within the window), `authors`, distinct authors, and `ownership`, the share of its commits
  by its most frequent author, in percent. Authors are told apart by a hash of their lowercased email
  after the `.mailmap` of the `--rev` tree (never the working tree's); no name or address is
  printed.
- **Coupling**: every pair of files at least `--min-coupling` (default 3) commits change together,
  counting only commits that change at most `--max-changeset` (default 30) files, so formatting runs
  and mass renames do not couple everything. `support` is the shared commits over every commit of the
  window and `confidence` over the commits of the less often changed file of the pair, both in
  percent. Pairs come most often first, then by paths.
- **Hotspots**: every changed file in a supported language whose blob at `--rev` has any
  `complexity`, the cyclomatic complexity summed over its functions (the [metrics](#metrics) of the
  blob, not the working tree). Its `score` is its complexity over the highest among hotspots times
  its commits over the highest, times 100: 100 for a file that is both the most complex and the most
  changed. Hotspots are ranked by score, then by path; `rank` starts at 1.

Commits are diffed and hotspot files parsed in parallel, each worker with its own repository handle;
the output is sorted, so it is the same on every run and any number of threads. Test files are
reported like any other; tolva leaves them out of what it reads ([In tolva](#in-tolva)).

## Command and output

```
tolva-metrics [--root DIR] [--changed FILE|-] [--pretty] [--timings] [PATH...]
tolva-metrics duplicates [--root DIR] [--min-tokens 50] [--min-lines 5] [--abstract-identifiers]
                         [--abstract-literals] [--pretty] [--timings] [PATH...]
tolva-metrics graph [--root DIR] [--pretty] [--timings] [PATH...]
tolva-metrics api [--root DIR] [--pretty] [--timings] [PATH...]
tolva-metrics behavior [--root DIR] [--pretty] [--timings] [PATH...]
tolva-metrics history [--root REPO] [--rev HEAD] [--since 180] [--min-coupling 3]
                      [--max-changeset 30] [--pretty] [--timings]
```

`--timings` (0.12.0) writes the duration of each phase to stderr as one JSON line after the
report, which stays as it is on stdout ([Performance](#performance)).

Paths are files or directories relative to `--root` (default `.`); directories are walked honoring
`.gitignore` and hidden files are skipped. `--changed` measures only the listed files (one path per
line, as `git diff --name-only` prints them), skipping deleted and unsupported ones. Files are parsed
in parallel. The JSON on stdout is deterministic: files by path, functions by start line, end line,
then name.

```json
{
  "schema": 2,
  "files": [
    {
      "path": "src/grade.py",
      "language": "python",
      "lines": 45,
      "code": 31,
      "comment": 3,
      "blank": 11,
      "commentDensity": 8.82,
      "functions": [
        {
          "name": "grade",
          "start": 6,
          "end": 13,
          "length": 8,
          "nloc": 7,
          "params": 2,
          "cyclomatic": 4,
          "cognitive": 5,
          "nesting": 2,
          "halstead": {
            "distinctOperators": 10,
            "distinctOperands": 10,
            "operators": 18,
            "operands": 13,
            "vocabulary": 20,
            "length": 31,
            "volume": 133.98,
            "difficulty": 6.5,
            "effort": 870.87
          },
          "maintainability": 66.13,
          "exported": true,
          "documented": true
        }
      ]
    }
  ],
  "totals": {
    "files": 1,
    "lines": 45,
    "code": 31,
    "comment": 3,
    "blank": 11,
    "functions": 1,
    "exported": 1,
    "documented": 1
  }
}
```

`schema` is bumped on any incompatible change; fields are only added otherwise. Schema 2 added
`commentDensity`, `nesting`, `halstead`, `maintainability`, `exported`, and `documented`, and the
totals `exported` and `documented`; every field of schema 1 is unchanged, and the provider reads
only the schema of the pinned binary. Version 0.6.0 added the per-file `assertions`, left out when
0, within schema 2, and version 0.10.0 the per-file `smells` and `tests`, left out when empty. `language` is one of the table ids above.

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

`graph` reports with a `schema` of its own; files and directories are ordered by path, cycles by
their members, and external packages by name:

```json
{
  "schema": 1,
  "files": [
    {
      "path": "src/a.ts",
      "language": "typescript",
      "fanIn": 3,
      "fanOut": 1,
      "instability": 0.25,
      "imports": ["src/b.ts", "src/types.ts"],
      "typeOnly": ["src/types.ts"],
      "external": ["express"],
      "unresolved": 0,
      "exportedCount": 1,
      "exported": ["a"]
    }
  ],
  "directories": [
    {
      "path": "src",
      "files": 3,
      "afferent": 1,
      "efferent": 1,
      "instability": 0.5,
      "exportedCount": 3
    }
  ],
  "cycles": [{ "id": "742cd7f79a23ca10", "size": 2, "members": ["src/a.ts", "src/b.ts"] }],
  "runtimeCycles": [],
  "external": [{ "name": "express", "importers": 1 }],
  "classes": [
    {
      "path": "src/view.ts",
      "name": "View",
      "line": 3,
      "superclass": "Base",
      "methods": 3,
      "wmc": 4,
      "dit": 1,
      "noc": 1,
      "lcom4": 2
    }
  ],
  "totals": {
    "files": 6,
    "edges": 8,
    "typeOnlyEdges": 2,
    "external": 3,
    "unresolved": 1,
    "cycles": 1,
    "runtimeCycles": 0,
    "filesInCycles": 2,
    "maxFanOut": 4,
    "exported": 5,
    "classes": 1
  }
}
```

`edges` counts each importing and imported pair once, `typeOnlyEdges` those of them that are
type-only, and `filesInCycles` the members of `cycles`. The fields `typeOnly`, `runtimeCycles`,
`classes`, and their totals were added in tolva-metrics 0.7.0 without a schema change. Rust imports through a re-export resolve to the defining module since 0.8.0. `tests/graph.rs` checks every directory of
`tests/graphs` against its `expected.json`; manifests and JavaScript and TypeScript sources there
are named `<name>.fixture` so this repository does not read them as its own, and the test copies
each fixture under their real names.

`api` reports with a `schema` of its own, added in tolva-metrics 0.11.0; `type`, `visibility`,
`returns`, and `reexports` are left out where nothing is written; `reexported` and `unmeasured`
were added in 0.13.0 without a schema change and are left out when empty. `tests/api.rs` checks every
directory of `tests/apis` against its `expected.json`, copying manifests stored as `<name>.fixture`
as the graph tests do:

```json
{
  "schema": 1,
  "files": [
    {
      "path": "src/cart.ts",
      "language": "typescript",
      "signatures": [
        {
          "name": "Cart.add",
          "kind": "method",
          "line": 18,
          "exported": true,
          "visibility": "public",
          "params": [
            { "name": "item", "type": "Item", "optional": false, "rest": false },
            { "name": "quantity", "type": "number", "optional": true, "rest": false }
          ],
          "returns": "void"
        }
      ]
    },
    {
      "path": "src/index.ts",
      "language": "typescript",
      "signatures": [],
      "reexports": ["src/cart.ts"],
      "reexported": [{ "name": "Cart", "line": 1 }]
    }
  ],
  "unmeasured": ["src/broken.ts"]
}
```

`history` reports with a `schema` of its own; `head` is the commit id, `headTime`, `since`,
`firstCommit`, and `lastCommit` are seconds since the epoch, `commits` and `authors` count the
window, and files are by path:

```json
{
  "schema": 1,
  "head": "a2844b53aa20ff0bc0a73f2027862479b86eafa9",
  "headTime": 1770681600,
  "days": 180,
  "since": 1755129600,
  "commits": 6,
  "authors": 3,
  "files": [
    {
      "path": "src/app.ts",
      "commits": 4,
      "added": 7,
      "removed": 0,
      "authors": 2,
      "ownership": 50.0,
      "firstCommit": 1767225600,
      "lastCommit": 1769817600
    }
  ],
  "couplings": [
    { "paths": ["src/app.ts", "src/util.ts"], "commits": 3, "support": 50.0, "confidence": 75.0 }
  ],
  "hotspots": [{ "rank": 1, "path": "src/app.ts", "complexity": 5, "commits": 4, "score": 100.0 }]
}
```

`tests/history.rs` builds that repository (fixed authors, dates, a side branch merged back, a binary
file, a deletion, and a `.mailmap`) with `git` in the test and checks the report against
`tests/history/expected.json`, that the window follows `--rev` and not the clock, and that working
tree edits change nothing.

## Parity with lizard

`tests/golden.rs` checks every fixture against its `expected.json`; `tests/parity.rs` checks the
same fixtures against lizard 1.26.1's recorded output (`scripts/record-lizard.sh`), cyclomatic,
`nloc`, end line, and name, listing each deliberate difference. The JavaScript, TypeScript, and
TSX fixtures are stored as `<name>.fixture`, so the repository's own unused-file check does not
report them; the tests, the recording script, and `scripts/engine-golden.ts` read a copy under
their real names. On this repository's `packages/`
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
leaves), the lines do not. The JavaScript and TypeScript fixtures are stored as `<name>.fixture`, so
the repository's own unused-file check does not report them, and both tests (and the recording
script) read a copy under their real names. On this repository's `packages/` at 50 tokens and 5 lines, jscpd reports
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
binary with all grammars and gitoxide is about 15 MB. `history` over this repository's last 180 days
(313 commits, 1,887 files) takes 0.12 s, or 1.0 s on one thread, almost all of it parsing the
hotspot candidates; walking and diffing the commits takes 40 ms.

Over the pinned corpus (below; 1,936 files), on the same machine shared with other work,
`scripts/bench-engine.ts` timed 0.12.0 against 0.10.0 (medians of 10 samples on 32 threads, of 5
on one; the other subcommands moved within their noise):

| Subcommand | 0.10.0, 32 threads | 0.12.0, 32 threads | 0.10.0, 1 thread | 0.12.0, 1 thread |
| ---------- | ------------------ | ------------------ | ---------------- | ---------------- |
| `graph`    | 318 ms ± 9         | 195 ms ± 6         | 4.0 s ± 0.5      | 1.8 s ± 0.2      |

`graph` parsed every file twice and measured its smells and assertions only to read its functions;
it now measures the functions on the tree it already has. The metrics run and `history`'s hotspots
already parsed each file once, so they stay as they were. The reports are byte for byte the same.
Further optimizing is left to tolva itself, driven by the signals below.

### The performance loop

- **Corpus.** `crates/tolva-metrics/scripts/bench-corpus.sh <dir>` clones this repository at a
  pinned commit from the local clone (or `TOLVA_BENCH_SOURCE`) and checks the commit and tree
  hashes, git's checksums of every file, so nothing is vendored and every run reads the same
  bytes; `history` reads the clone's own history up to that commit.
- **Benchmarks in the crate.** `cargo bench -p tolva-metrics --bench engine` runs divan (pinned)
  over `TOLVA_BENCH_CORPUS`, or the crate's test fixtures without it: each subcommand end to end
  (`subcommand::metrics`, `duplicates`, `graph`, `api`, `history`) and each phase alone over files parsed
  once (`phase::parse`, `lines`, `functions`, `smells`, `assertions`, `tokens`, `imports`), with
  warm-up, a fixed sample count, and allocations counted per phase. Divan is not built for
  WebAssembly.
- **End to end in CI.** `scripts/bench-engine.ts --corpus <dir> --head <binary> [--base <binary>]`
  times each subcommand both builds have, after warm-up runs, the builds taking turns within each
  sample in alternating order so that drift of the runner reaches both alike, and writes a
  [`tolva-bench`](../interfaces/ci-contract.md#tolva-bench) file: the median wall time in
  milliseconds, the sample count, and the standard deviation per subcommand, the base's beside the
  head's. The `bench` job of tolva's CI builds the engine of the pull request's head and of its
  merge base on one runner, times both, and uploads the file, which Verify reads (the `bench`
  module: one indicator per benchmark, and `bench/regression` for a benchmark worse than its base
  beyond the threshold and the noise). It runs on pull requests that change `crates/`, the Cargo
  manifests, or the toolchain, and on `main`, where it times the head alone for `quality:record`.
- **Phases of one run.** `--timings` writes `{"timings":{"total_ms":…,"phases":{"parse":{"ms":…,"calls":…},…}}}`
  to stderr: `discover`, `read`, `parse`, `lines`, `functions`, `smells`, `assertions`, `tokens`,
  `groups`, `imports`, `resolve`, `history`, `report`, and `serialize`, those that ran. Phases run
  per file (`read` through `imports`) are summed over every file and thread, so on several cores
  they add up to more than `total_ms`, the wall time; with `RAYON_NUM_THREADS=1` they add up to it.
  Schema consumers read stdout and never see it.
- **Profiles.** `scripts/profile-engine.sh [timings|allocs|samply|flamegraph] [--corpus <dir>] [-- <subcommand>]`
  prepares the corpus and runs the engine built with the `profiling` profile (release with line
  tables): `timings` and `allocs` need nothing beyond cargo; `samply` (`cargo install --locked samply`)
  opens the Firefox Profiler, and `flamegraph` (`cargo install --locked flamegraph`) writes
  `target/flamegraph.svg`, both needing `kernel.perf_event_paranoid` at 1 or lower on Linux. Where
  perf events are unavailable (WSL without root, containers), a `pprof`-based harness linking the
  library samples through `SIGPROF` instead; the `graph` change above was found that way.

### Signals and gates for optimizing

The loop is built as the evidence a performance work type acts on and is gated by, for the engine
and for any repository that publishes `tolva-bench`:

- **Stable names.** A benchmark's `name` is its identity: the indicator `bench/result:<name>`, the
  fingerprint of its `bench/regression` signal, and the key `compareBenchmarks` pairs head and base
  by. Renaming one starts a new series. The engine's are `engine/<subcommand>` (`engine/metrics`,
  `engine/duplicates`, `engine/graph`, `engine/history`, and `engine/api` where the build has it),
  and divan's `subcommand::<name>` and `phase::<name>`.
- **Spread with every value.** Each benchmark carries `samples` and `stddev`, so a change is judged
  against the noise of the runs that measured it, not a fixed margin.
- **Same-runner comparison in code.** `compareBenchmarks(head, base, limits)` (`@tolva/plugin`)
  pairs benchmarks by name and unit and gives each `worse` (percent of the base, positive when
  worse either way) and an outcome: `regressed` or `improved` only past both
  `limits.threshold` percent and `limits.noise` standard deviations of the difference, else
  `unchanged`. The `bench` module's `bench/regression` is its `regressed` outcomes over CI's
  artifact; a recipe that builds and times base and head itself calls it on its own runs, and its
  `improved` outcomes are the evidence an optimization worked.
- **Profile contract.** `scripts/profile-engine.sh timings [--corpus <dir>] [-- <subcommand>]`
  builds the `profiling` engine and prints the `--timings` JSON as the last line of stdout, with
  build output on stderr; it exits non-zero when the build or the run fails. The other modes are
  for people.

Every optimization keeps the golden tests (`tests/golden.rs`, the graph, duplicates, smells, and
history goldens) identical; a change that alters a report is not an optimization.

## In tolva

The engine is one provider, `tolva-metrics` (`codeMetrics` in `@tolva/plugin`, next to
`sourceFiles`, since several check plugins read it and plugins never import each other; `rawValueRule` builds the raw values below over its non-test, non-generated files). It runs the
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
- **deep nesting**: `complexity/deep-nesting` reports functions whose `nesting` is over
  `modules.complexity.maxNesting` (default 4), with the `[path, name]` fingerprint keys of the other
  function rules. It reads the engine alone and has no fallback: without the binary it does not run.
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
- **architecture**: the `tolva-metrics-graph` provider runs `tolva-metrics graph --root {root}` and
  keeps the graph among non-test, non-generated files: their imports of each other and the cycles
  made of them alone. Type-only imports are no edges there by default: the files lose them from
  their `imports` and the cycles are the engine's `runtimeCycles`, so an `index.ts` and a
  `render.ts` that import each other's types for signatures are no cycle, and the `graph/*` values
  are over runtime edges. `modules.architecture.typeOnlyEdges: include` keeps them (every edge and
  `cycles`). `architecture/dependency-cycle` reports each cycle, with the sorted member paths as
  its fingerprint keys, so it keeps its fingerprint while the same files form it, whichever edges
  count. It applies where the repository has a language the engine reads imports of, and has no
  fallback. The classes of product files feed the `classes/*` raw values, and
  `architecture/low-cohesion` reports each class whose `lcom4` is over
  `modules.architecture.maxLcom4`, fingerprinted by `[path, class name]`. It is off unless that
  option is a positive whole number: LCOM4 splits a class whose methods reach shared state only
  through other objects, so a budget is the repository's call.
- **smells**: the `smells` module counts each smell kind and test case trait as a raw value
  (below) and reports a few with conservative budgets, each fingerprinted by path and function (or
  test case name), so a smell keeps its fingerprint while the code around it moves.
  `smells/swallowed-exception` reports each function with an `empty-catch`;
  `smells/flag-arguments` each function with more `flag-param`s than
  `modules.smells.maxFlagParams` (default 2); `smells/god-file` each non-test file with more named
  functions than `modules.smells.maxFunctions` (default 50) or exported ones than
  `modules.smells.maxExports` (default 30); `security/eval-call` each function with a
  `dynamic-eval`; `tests/focused` each focused test case; and `tests/long-test` each test case
  longer than `modules.smells.maxTestLength` lines (default 100). Magic numbers, unused private
  functions, test cases without assertions, and the rest are counted, never reported: they are
  where a pattern misreads most (a named constant elsewhere, a helper that asserts), so they move
  the trade-off but raise no finding. Test case values read test files and Rust files, whose tests
  sit in the module they test, without `fixtures`, `__fixtures__`, and `testdata` directories.
  It has no fallback.
- **Raw values**: informational value metrics fed by the engine alone, over non-test,
  non-generated files of the languages it supports; the two `tests/` values read the test files
  instead, by the language-neutral test paths and the ecosystems' own (`testFiles`). Without the
  engine they have no value, so switching providers never moves them. They are recorded and charted, never judged
  ([measurements](../interfaces/modules.md#measurements)).

| Indicator                       | Value                                                                       |
| ------------------------------- | --------------------------------------------------------------------------- |
| `complexity/cyclomatic-total`   | Cyclomatic complexity summed over functions                                 |
| `complexity/cyclomatic-max`     | The highest cyclomatic complexity of one                                    |
| `complexity/cognitive-total`    | Cognitive complexity summed over functions                                  |
| `complexity/nesting-max`        | The highest `nesting` of one                                                |
| `complexity/params-max`         | The most `params` of one                                                    |
| `docs/comment-density`          | `comment` over `comment + code` of every file, in percent (up)              |
| `docs/doc-coverage`             | `documented` among `exported` functions, in percent (up); none without any  |
| `duplicates/lines`              | Lines inside a block `duplicates/block` reports, once each                  |
| `duplicates/ratio`              | Those lines over every line, in percent                                     |
| `graph/cycles`                  | Cycles `architecture/dependency-cycle` reports                              |
| `graph/max-fan-out`             | The most product files one product file imports                             |
| `graph/avg-instability`         | The mean `Ce / (Ca + Ce)` of directories with an import across their border |
| `api/exported-count`            | Exported functions summed over files: the public API surface                |
| `classes/count`                 | Classes of product files                                                    |
| `classes/wmc-max`               | The highest `wmc` of one                                                    |
| `classes/lcom4-max`             | The highest `lcom4` of one                                                  |
| `classes/dit-max`               | The highest `dit` of one                                                    |
| `metrics/code-lines`            | Lines of code (`code`), without comments                                    |
| `metrics/files`                 | Files the engine measured                                                   |
| `metrics/function-length-p90`   | The nearest-rank 90th percentile of `nloc` over functions; none without any |
| `metrics/halstead-volume-total` | Halstead `volume` summed over functions                                     |
| `metrics/maintainability-avg`   | The mean `maintainability` of functions (up); none without any              |
| `metrics/churn-files`           | Files the history changed in the window                                     |
| `metrics/hotspot-top-score`     | The `score` of the hottest file; none without hotspots                      |
| `tests/test-ratio`              | `code` of test files over `code` of the rest (up); none without the rest    |
| `tests/assertion-density`       | `assertions` of test files per 100 lines of their `code` (up); none without |
| `smells/empty-catch`            | `empty-catch` smells, broken down by function                               |
| `smells/catch-all`              | `catch-all` smells, broken down by function                                 |
| `smells/magic-numbers`          | `magic-number` smells, broken down by function                              |
| `smells/long-conditions`        | `long-condition` smells, broken down by function                            |
| `smells/large-switches`         | `large-switch` smells, broken down by function                              |
| `smells/deep-callbacks`         | `deep-callback` smells, broken down by function                             |
| `smells/flag-params`            | `flag-param` smells, broken down by function                                |
| `smells/unused-private`         | `unused-private` smells, broken down by function                            |
| `smells/god-files`              | Files `smells/god-file` reports                                             |
| `security/dynamic-eval`         | `dynamic-eval` smells, broken down by function                              |
| `security/dynamic-import`       | `dynamic-import` smells, broken down by function                            |
| `tests/no-assertion`            | Test cases neither skipped nor with an assertion, broken down by test case  |
| `tests/skipped`                 | Skipped test cases                                                          |
| `tests/sleep`                   | Test cases with a sleep                                                     |
| `tests/conditional`             | Test cases with a conditional                                               |

### API in tolva

`stage:verify` runs `tolva-metrics api --root {root}` (`apiSurfaceTool` and `apiSurfaceAt` in
`@tolva/plugin`) as a [local tool](../interfaces/modules.md#local-tools) at the base and the head
trees, cached per tree like every engine run, keeps non-test, non-generated files, and diffs the
exported signatures in core (`diffApi`), public where `publicPaths` reaches the file from the
ecosystems' `apiEntries` (or `api.entries`) through `reexports`, with the dropped `reexported`
names as removals and the `unmeasured` files of either tree left out: the
[API check](../stages/verify/static.md#api). It runs
where an active module reads the engine; without the binary it is skipped, never failed.

### History in tolva

The history is a second provider, `tolva-metrics-history` (`codeHistory` in `@tolva/plugin`), in
the `metrics` module: `tolva-metrics history --root {repository} --rev {revision}`, a
[local tool](../interfaces/modules.md#local-tools) that gets the repository and the commit being
checked instead of a checkout, so its runs are cached by the commit (`commit:<sha>`) rather than the
tree; for the working tree the commit is `HEAD`. It is the same binary at the same pin as the
metrics, so `repo:doctor` lists it once. `historyValueRule` builds the two raw values above over
the history of non-test, non-generated files (`productHistory`); hotspots keep the ranks and scores
the engine gave them, so a test file can hold rank 1 and the top product hotspot be rank 2.

Hotspots are evidence for ordering, never a reason to act on their own:

- **Improve** reads them (`hotspotsAt`) when an active module reads the history, and gives each
  candidate the highest hotspot score among the files its signals are in. It breaks ties in
  Improve's score, goes to `rank` as a candidate fact, and is recorded in the result as `hotspot`,
  which the daemon reads as the item's `hotspot` fact
  ([scheduler](scheduler.md#bounded-judgment)).
- **`repo:status`** lists the five hottest files at `HEAD` after the quality, with their score,
  complexity, and commits; nothing without the engine.

### Getting the binary

The engine is `launcher: 'binary'`, pinned to the crate's version (`builtFrom:
crates/tolva-metrics`; a unit test and the weekly tool pins check compare them), and ships as npm
packages ([Distribution](#distribution)) that tolva finds next to itself. tolva never builds or
fetches it, with or without `tools.fetch`. It resolves, in order, the first that runs and names the
pinned version:

1. **This platform's package** (`@tolva/metrics-linux-x64-gnu`, …), installed with `@tolva/cli`
   as an optional dependency: the package's `version` is the pin and its executable has the SHA-256
   embedded in this build of tolva at release ([Checksums](#checksums)); a development build,
   which embeds none for the pin, checks the SHA-256 the package's `package.json` declares instead.
2. **`tolva-metrics` on the PATH**, as for every tool: PATH entries inside the repository under
   review are dropped, so a pull request cannot supply the binary. `cargo install --locked --path
crates/tolva-metrics` from a tolva checkout installs it, and CI builds it (`cargo build --locked
--release -p tolva-metrics`) and installs it to `$RUNNER_TEMP/bin` before `quality:check`, so
   tolva measures itself with the engine of the commit.
3. **`@tolva/metrics-wasm`**, verified the same way and run through `node:wasi` (below), on a
   platform without a package (FreeBSD, Windows on Arm) or where npm skipped optional dependencies.
   A package whose file does not have the embedded SHA-256 is refused with that reason, not passed
   over: the engine is then missing until tolva is reinstalled.
4. Otherwise the engine is missing: `complexity` and `duplicates` fall back to lizard and jscpd
   (`fallbackFor`), and what reads the engine alone (raw values, `complexity/deep-nesting`,
   `architecture/dependency-cycle`, the `smells` module) does not run.

Packages are resolved from tolva's own location as Node.js resolves its dependencies
(`createRequire(import.meta.url)`), never from the checkout a tool runs on, so they carry exactly
the trust of the installed `@tolva/cli`; the embedded checksum pins each file to the engine
release the CLI was released against, so a package swapped or altered after install, or a
corrupt one, does not run, and the npm provenance of each package and the build provenance
attestation of each release asset tie it to the workflow run that built it. The history subcommand
has no WebAssembly build (gitoxide cannot read objects on WASI), so `tolvaHistoryTool` declares the
platform packages only and resolves on its own; on a WebAssembly-only install `repo:doctor` warns
on the engine's line that hotspots (history) are unavailable (the tool's `feature`), while the
metrics run.

Runs of the engine are cached by the SHA-256 of the build that ran (the package's file, or the
executable the PATH finds) as well as the version, invocation, and tree, so a locally rebuilt
engine of the same version never reuses another build's results.

The gate actions install the packages of the pinned version next to their `tolva-ci` bundle
(`packages/ci/dist/node_modules`, through `node scripts/engine-packages.ts manifest`, the same
optional dependencies the CLI declares) and goes on without them when they are not published yet.

### Distribution

Decided in slice 4: prebuilt **executables per platform as optional npm packages**, esbuild-style,
run by the tool runner, plus a **WASI build** as the universal fallback; not a napi-rs addon. The
engine stays a tool: a process boundary, JSON over stdout, the runner's timeout and scratch
directories, the output cache, and the same `--version` probe as every tool, so a crash or a hang
in a grammar cannot take the CLI down and nothing about the engine needs a second code path. An
addon would load native code into tolva's own process, need N-API builds per Node.js ABI, and give
up the timeout; it would save one process start per run (milliseconds against a 0.1 s run).

| Package                           | Build                                                            |
| --------------------------------- | ---------------------------------------------------------------- |
| `@tolva/metrics-linux-x64-gnu`    | `x86_64-unknown-linux-gnu`, glibc 2.17 through cargo-zigbuild    |
| `@tolva/metrics-linux-arm64-gnu`  | `aarch64-unknown-linux-gnu`, glibc 2.17 through cargo-zigbuild   |
| `@tolva/metrics-linux-x64-musl`   | `x86_64-unknown-linux-musl`, static                              |
| `@tolva/metrics-linux-arm64-musl` | `aarch64-unknown-linux-musl`, static                             |
| `@tolva/metrics-darwin-x64`       | `x86_64-apple-darwin`                                            |
| `@tolva/metrics-darwin-arm64`     | `aarch64-apple-darwin`                                           |
| `@tolva/metrics-win32-x64-msvc`   | `x86_64-pc-windows-msvc`, static C runtime                       |
| `@tolva/metrics-wasm`             | `wasm32-wasip1`, C grammars compiled with wasi-sdk; no `history` |

Each platform package declares `os`, `cpu`, and on Linux `libc`, so npm installs only the one that
fits, and holds `bin/tolva-metrics` and a `tolvaTool` entry (`{ "file", "sha256" }`) in its
`package.json`; it has no `bin`, so it never shadows anything on the PATH. Every package is
published at the crate's version, and `@tolva/cli` depends on all of them as optional dependencies
at the version it pins (`tolvaMetricsTool.prebuilt`), so a CLI release always runs the engine its
code was written against.

**WASI.** `packages/runtime/src/tools/wasi-run.ts` (bundled as `dist/wasi-run.js`) runs a
`wasm32-wasip1` module as its own process: `node --no-warnings wasi-run.js [--dir <path>]...
<module.wasm> [args]`. The module sees only the preopened directories (the parent of its working
directory by default, which for a tool run is the scratch directory holding the checkout and the
output), no environment variables, and no network; its exit code is the process's. The engine runs
unchanged there: rayon falls back to the calling thread, and tree-sitter's `Language` is loaded
per use instead of kept in the language table, since it is not `Send` on WebAssembly. The fallback
measures this repository in about 1.4 s on one thread against 0.12 s natively on every core, with
identical output.

### Checksums

A release build of `@tolva/cli` embeds the SHA-256 of every engine package at the pinned version in
`packages/runtime/src/tools/embedded-checksums.ts`, keyed by version and package name. The CLI
release (`release.yml`) generates it, once the pinned version is on npm, from the `SHA256SUMS` of
the engine's GitHub release (`node scripts/engine-checksums.ts SHA256SUMS`, which requires a sum for
every package) and commits it with the release, so the tag and the gate action built from it embed
the same checksums. Resolution checks a package's file against the embedded SHA-256 and ignores what
the package declares; the package's own `tolvaTool.sha256` counts only for a version the build
embeds nothing for: a development build, or `main` between a crate bump and the next CLI release.
`repo:doctor` says which applies on a `prebuilt` line per tool with packages.

**Releasing.** `.github/workflows/engine-release.yml` runs on a `tolva-metrics-v<version>` tag that
must name the crate's version, and as a dry run by hand. It builds every target (cargo-zigbuild for
Linux on x64 and arm64 runners, macOS and Windows runners, wasi-sdk for WebAssembly, toolchains
downloaded and checked by SHA-256 in `crates/tolva-metrics/scripts/install-toolchain.sh`), checks
each build it can run against the golden fixtures (`scripts/engine-golden.ts`), lays out the
packages and the release assets with `SHA256SUMS` (`scripts/engine-packages.ts pack`), dry-runs
`npm publish`, and on a tag publishes each package not yet published with npm trusted publishing
and provenance, attests the build provenance of every release asset
(`actions/attest-build-provenance`, with `attestations: write` in the publish job only; check one
with `gh attestation verify <file> --repo tolva-dev/tolva`), and creates the GitHub release with
the builds and their checksums. The CLI release
(`release.yml`) adds the optional dependencies only when the pinned version is on npm, so a CLI
release before the first engine release still ships, without the engine. CI's `wasm` job builds
the WebAssembly engine on every pull request and runs the golden fixtures through `wasi-run` and the
crate's tests on WASI.

### tolva's own CI

The `check` job builds the engine from source and puts it on the PATH before `quality:check`, so
tolva measures itself, and its CI contract SARIF, with the engine of the commit, which may be ahead
of the published packages; this build stays after publication. The `verify` job gates pull
requests through the gate action (`uses: ./`), which installs the `@tolva/metrics-*` packages of the
crate's version next to its bundle: before the first engine release that install fails and Verify
runs without the engine on both trees (complexity and duplicates through lizard and jscpd); once the
version is published, Verify runs the packaged engine with no workflow change, checked against the
checksums committed with the last CLI release or, for a newer crate version, against what each
package declares. A pull request that bumps the crate to an unpublished version measures both trees
without the engine again, so the comparison stays like for like. Verify needs no build-from-source
step, before or after publication.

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
4. **Distribution** ([Distribution](#distribution)): prebuilt executables as per-platform optional
   npm packages of `@tolva/cli` and a WASI build as the universal fallback, run by the tool runner,
   so `npx tolva` and the gate action need no Rust toolchain; the release workflow and the
   resolution are done, and the packages are published from the first `tolva-metrics-v*` tag.
   Hardened in [#383](https://github.com/tolva-dev/tolva/issues/383): checksums embedded at
   release, build provenance attestations, and doctor's note on WebAssembly-only installs.
   External tools stay as the fallback until the engine has shipped there.
5. **Function and file metrics** (done, [#365](https://github.com/tolva-dev/tolva/issues/365)):
   nesting, Halstead, the maintainability index, comment density, and doc coverage in schema 2,
   their raw values, and `complexity/deep-nesting`.
6. **Import graph** (done, [#367](https://github.com/tolva-dev/tolva/issues/367),
   [Import graph](#import-graph)): imports resolved per ecosystem, coupling and instability per
   file and directory, cycles, and exported API surface, behind `architecture/dependency-cycle` and
   the `graph/*` and `api/exported-count` raw values, which the [trade-off](../stages/verify/tradeoff.md)
   scores like every indicator. Follow-ups ([#379](https://github.com/tolva-dev/tolva/issues/379)):
   type-only edges and runtime cycles, Rust paths and Java same-package names in code, and the CK
   metrics of classes (WMC, DIT, NOC, LCOM4). Then ([#388](https://github.com/tolva-dev/tolva/issues/388)):
   the `classes/*` raw values, the opt-in `architecture/low-cohesion`, and Rust imports through a
   re-export resolved to the defining module.
7. **History** (done, [#366](https://github.com/tolva-dev/tolva/issues/366),
   [History](#history)): churn, age, authors, change coupling, and hotspots with gitoxide; the raw
   values `metrics/churn-files` and `metrics/hotspot-top-score`, an Improve tie-breaker, and the
   hotspots in `repo:status`. The Web UI does not show them yet.
8. **Test metrics** (done, [#368](https://github.com/tolva-dev/tolva/issues/368),
   [Assertions](#assertions)): assertions per file in 0.6.0 and the raw values `tests/test-ratio`
   and `tests/assertion-density`. Mutation testing is designed, not built
   ([#381](https://github.com/tolva-dev/tolva/issues/381)).
9. **API surface** (done, [#401](https://github.com/tolva-dev/tolva/issues/401),
   [API surface](#api-surface)): signatures per file in 0.11.0, the base ↔ head API diff, the
   `api/breaking-change` and `api/added` findings, `api/breaking-changes` in the trade-off, and
   breaking changes making a release major.
10. **Behavior** (first slice, [#483](https://github.com/tolva-dev/tolva/issues/483),
    [Behavior](#behavior)): CLI commands and flags, HTTP routes, and test names per file in 0.15.0,
    the gains of the trade-off, and `tradeoff/untested-capability`.
