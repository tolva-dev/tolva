//! What smells and test cases look like in each language, by language id.

mod go;
mod java;
mod javascript;
mod python;
mod ruby;
mod rust;

use tree_sitter::Node;

/// One language's smells and test cases.
pub struct Smells {
    /// Node kinds of calls (and macro invocations, `new` expressions) whose callee is read.
    pub calls: &'static [&'static str],
    /// Kinds of the first child after a callee: argument lists, blocks.
    pub arguments: &'static [&'static str],
    pub catches: Catches,
    /// Logical operators that join a condition (`&&`, `or`).
    pub conditions: &'static [&'static str],
    /// Switch kinds, each with the kinds of its arms.
    pub switches: &'static [(&'static str, &'static [&'static str])],
    /// Anonymous function, closure, and block kinds.
    pub callbacks: &'static [&'static str],
    pub numbers: Numbers,
    pub flags: Flags,
    /// Calls that run code or a shell command built at run time.
    pub evals: &'static [Dynamic],
    /// Literal kinds that run a shell command when interpolated (Ruby's backticks).
    pub shells: &'static [&'static str],
    /// Calls that load a module named at run time.
    pub imports: &'static [Dynamic],
    pub tests: Tests,
}

/// How a language catches exceptions.
pub struct Catches {
    /// Handler kinds with where their body is.
    pub handlers: &'static [(&'static str, Body)],
    /// Statement kinds that do nothing (`pass`): a body of only these is empty.
    pub empty: &'static [&'static str],
    /// Kinds that throw again (`throw`, `raise`).
    pub throws: &'static [&'static str],
    /// Whether a handler catches every exception (`except:`, `catch (Exception e)`).
    pub catch_all: fn(Node, &[u8]) -> bool,
}

/// Where a handler's body is.
#[derive(Clone, Copy)]
pub enum Body {
    /// In this field; an empty body without one.
    Field(&'static str),
    /// The last child of this kind.
    Child(&'static str),
}

/// Number literals and the places that name them.
pub struct Numbers {
    pub kinds: &'static [&'static str],
    /// Kinds between a number and the place it is in (`-`, parentheses).
    pub wrappers: &'static [&'static str],
    /// (kind, field) that names a number it holds: a declaration, a keyword argument, a case label;
    /// an empty field for any child.
    pub named: &'static [(&'static str, &'static str)],
    /// Kinds whose numbers never count (attributes, annotations, types).
    pub outside: &'static [&'static str],
}

/// Boolean parameters, by type or default.
pub struct Flags {
    /// (parameter kind, type field).
    pub typed: &'static [(&'static str, &'static str)],
    /// (parameter kind, default value field).
    pub defaulted: &'static [(&'static str, &'static str)],
    /// The boolean type names.
    pub bools: &'static [&'static str],
    /// Kinds after which parameters are passed by name (`*` in Python).
    pub keyword_only: &'static [&'static str],
}

/// A call whose code, command, or module is dynamic when an argument is not a literal string.
pub struct Dynamic {
    /// The callee path (`::` read as `.`, whitespace removed); `*` stands for any run.
    pub callee: &'static str,
    pub argument: Argument,
}

/// Which argument makes a call dynamic.
#[derive(Clone, Copy)]
pub enum Argument {
    /// The first is not a literal string.
    First,
    /// The last is not a literal string.
    Last,
    /// There is one argument, and it is not a literal string (`system(cmd)`, not `system("ls", dir)`).
    Single,
    /// A literal shell (`sh`, `bash`) is followed by an argument that is not a literal string.
    Shell,
    /// The first is not a literal string and a keyword argument reads `shell=True`.
    ShellKeyword,
}

/// How a language declares test cases: calls with a block (`it('…', () => …)`) or functions.
pub struct Tests {
    /// Callee paths of test cases; `*` stands for any run.
    pub cases: &'static [&'static str],
    /// Callee paths of suites, which name and skip or focus the cases inside them.
    pub suites: &'static [&'static str],
    pub skipped: &'static [&'static str],
    pub focused: &'static [&'static str],
    /// Kinds of the block a test case runs.
    pub blocks: &'static [&'static str],
    /// Whether a test case call without a block is pending (`it 'works'` in `RSpec`).
    pub pending_without_block: bool,
    /// Function kinds that may be test cases.
    pub functions: &'static [&'static str],
    /// A name prefix that makes a function a test case (`test_`).
    pub prefix: Option<&'static str>,
    /// Text the parameters of a prefixed function must hold (`*testing.T`).
    pub parameter: Option<&'static str>,
    pub markers: Markers,
    /// Markers that make a function a test case (`test`, `Test`); `*` stands for any run.
    pub cases_marked: &'static [&'static str],
    /// Markers of helpers that are not test cases despite the prefix (`pytest.fixture`).
    pub helpers: &'static [&'static str],
    pub skipped_marked: &'static [&'static str],
    /// Markers that assert on their own (`#[should_panic]`).
    pub asserting_marked: &'static [&'static str],
    /// Calls, and bare words, inside a test case that skip it (`t.Skip`, `pytest.skip`).
    pub skips: &'static [&'static str],
    /// Calls that sleep (`time.sleep`, `setTimeout`).
    pub sleeps: &'static [&'static str],
    /// Whether conditionals are counted; Go's tests assert with `if`.
    pub conditionals: bool,
    /// Module kinds that hold only tests when marked `cfg(test)`.
    pub modules: &'static [&'static str],
}

/// Where a function's markers are: decorators, attributes, or annotations.
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Markers {
    None,
    /// Python's decorators.
    Decorators,
    /// Rust's attributes before the item.
    Attributes,
    /// Java's annotations among the modifiers.
    Annotations,
}

/// The table of the language with the id `language`; none for a language without one.
pub fn table(language: &str) -> Option<&'static Smells> {
    match language {
        "javascript" | "typescript" | "tsx" => Some(&javascript::JAVASCRIPT),
        "python" => Some(&python::PYTHON),
        "go" => Some(&go::GO),
        "rust" => Some(&rust::RUST),
        "java" => Some(&java::JAVA),
        "ruby" => Some(&ruby::RUBY),
        _ => None,
    }
}

/// No exception handling.
pub const NO_CATCHES: Catches = Catches {
    handlers: &[],
    empty: &[],
    throws: &[],
    catch_all: |_, _| false,
};

/// No tests declared by calls.
pub const NO_CASE_CALLS: Tests = Tests {
    cases: &[],
    suites: &[],
    skipped: &[],
    focused: &[],
    blocks: &[],
    pending_without_block: false,
    functions: &[],
    prefix: None,
    parameter: None,
    markers: Markers::None,
    cases_marked: &[],
    helpers: &[],
    skipped_marked: &[],
    asserting_marked: &[],
    skips: &[],
    sleeps: &[],
    conditionals: true,
    modules: &[],
};

/// The names a handler's caught types are written with, as identifiers or constants.
pub fn caught_names(node: Node, source: &[u8]) -> Vec<String> {
    crate::tree::traverse(node, |each| crate::tree::children(*each))
        .filter(|each| matches!(each.kind(), "identifier" | "type_identifier" | "constant"))
        .map(|each| crate::tree::text(each, source).to_string())
        .collect()
}
