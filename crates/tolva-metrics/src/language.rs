//! The per-language table: which syntax nodes mean what to the metrics.

/// What a syntax node contributes to the metrics.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Role {
    /// A function, method, or anonymous function measured on its own.
    Function,
    /// A conditional that can chain (`if`): a decision that nests; in an `else` position it is an
    /// `else if`.
    If,
    /// A loop, `catch`, or conditional expression: a decision that nests.
    Branch,
    /// A `switch`, `match`, or endless loop: nests and counts once for cognitive complexity, but
    /// its arms carry the decisions.
    Structure,
    /// A `case` or match arm, or a comprehension clause: a decision without nesting.
    Decision,
    /// An explicit `elif` or `elsif` clause.
    ElseIf,
    /// An `else` clause.
    Else,
    /// A lambda, closure, or block: deepens the nesting of what it holds.
    Nest,
    /// A binary expression: a decision when its operator is one of the logical operators.
    Logical,
    /// A parameter or destructured binding: a decision when it has a default value (a `value`
    /// or `right` field), which applies only when the argument is missing.
    Default,
    /// A comment.
    Comment,
    /// An expression statement: a comment when it holds only a string (a docstring).
    DocString,
    /// A string, template, or regular expression literal: one token to duplicate detection,
    /// except for the code of its interpolations.
    String,
    /// An interpolation inside a string: the code between its first and last token.
    Interpolation,
    /// A leaf that is a Halstead operand although the default would make it an operator, such as
    /// Rust's anonymous `true`.
    Operand,
    /// A leaf that is a Halstead operator although the default would make it an operand.
    Operator,
}

/// How functions are named: the `name` field first, then these fallbacks.
pub struct Naming {
    /// For anonymous functions: (parent kind, field) whose text names the function, such as the
    /// variable an arrow function is assigned to.
    pub parents: &'static [(&'static str, &'static str)],
    /// Kinds of the enclosing declarations whose `name` qualifies a method name (`Class::method`).
    pub qualifiers: &'static [&'static str],
    /// A field of the function itself that prefixes the name (`self.method`).
    pub receiver: Option<&'static str>,
}

/// One supported language: its grammar and the node kinds the metrics read.
pub struct Language {
    pub id: &'static str,
    pub extensions: &'static [&'static str],
    pub grammar: fn() -> tree_sitter::Language,
    /// Roles of named node kinds.
    pub nodes: &'static [(&'static str, Role)],
    /// Roles of anonymous tokens, such as a `case` keyword.
    pub tokens: &'static [(&'static str, Role)],
    /// Operators of [`Role::Logical`] nodes that count as decisions.
    pub logical_operators: &'static [&'static str],
    /// Functions without a `body` field (abstract or interface methods) are skipped.
    pub requires_body: bool,
    pub naming: Naming,
    pub docs: Docs,
    pub imports: Imports,
    /// How classes are declared, for their CK metrics; none without classes.
    pub classes: Option<Classes>,
}

/// The class declarations of a language and how their methods use the instance, for the CK
/// metrics (WMC, DIT, NOC, LCOM4).
pub struct Classes {
    /// Class declaration kinds; one without a `name` field (an anonymous class) is left out.
    pub kinds: &'static [&'static str],
    /// The steps from a class to its superclass: a field name, a child kind, or `*` for the first
    /// named child. The first superclass is the one counted.
    pub superclass: &'static [&'static str],
    /// Method kinds: those in the class body outside other methods and classes.
    pub methods: &'static [&'static str],
    /// Words that name the instance (`this`, `self`).
    pub selves: &'static [&'static str],
    /// (kind, object field, member field): a member used through the instance (`this.x`,
    /// `self.m()`).
    pub accesses: &'static [(&'static str, &'static str, &'static str)],
    /// Kinds whose text is a member (Ruby's `@x`).
    pub members: &'static [&'static str],
    /// Kinds whose text is a member when the class declares one by that name: a method or a
    /// field (Java's `x` for `this.x`, Ruby's bare call `m`).
    pub bare: &'static [&'static str],
    /// Kinds whose `name` declares a field in the class body (Java's `variable_declarator`).
    pub fields: &'static [&'static str],
}

/// How a language imports other modules: the nodes the import graph reads and how their targets
/// resolve.
pub struct Imports {
    /// Node kinds that import, and how each names its target.
    pub nodes: &'static [(&'static str, Import)],
    /// The kind of the node that declares the file's package (Java's `package_declaration`).
    pub package: Option<&'static str>,
    pub resolver: Resolver,
    /// How an import says it is needed only for type checking.
    pub type_only: TypeOnly,
    /// The kind of the child (a modifier or token) that exports an import again to the file's
    /// importers (Rust's `pub use`, JavaScript's `export … from`).
    pub reexport: Option<&'static str>,
}

/// How an import is marked as needed only for type checking, an edge that does not exist at run
/// time.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum TypeOnly {
    /// Imports always exist at run time.
    Never,
    /// The import has this anonymous `keyword` child, or every binding it makes has it: the
    /// children of a `lists` node, or of a `clauses` node where they are not lists themselves
    /// (`import type { A }`, `import { type A, type B }`, `export type { A } from`).
    Keyword {
        keyword: &'static str,
        clauses: &'static [&'static str],
        lists: &'static [&'static str],
    },
    /// Inside the `consequence` of a `kind` node whose `condition` is `name` or ends with `.name`
    /// (`if TYPE_CHECKING:`, `if typing.TYPE_CHECKING:`).
    Guard {
        kind: &'static str,
        name: &'static str,
    },
}

/// How an import node names what it imports.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Import {
    /// The string in this field (`import … from './a'`, Go's import spec).
    Source(&'static str),
    /// A call to one of these functions with a string as its first argument (`require('a')`).
    Call(&'static [&'static str]),
    /// Each path in this field, or the first named child without one, with use lists expanded
    /// (`import a.b`, `use crate::{a, b}`, `import a.b.*`).
    Path(Option<&'static str>),
    /// The path in `module`, importing the names in `names` from it (`from m import a, b`).
    From {
        module: &'static str,
        names: &'static str,
    },
    /// A module declared without a body, by its `name` (Rust's `mod a;`).
    Module,
    /// A path in code that starts with one of `roots`, outermost only and outside the `outside`
    /// kinds (Rust's `crate::a::f()` without a `use`).
    Qualified {
        roots: &'static [&'static str],
        outside: &'static [&'static str],
    },
    /// A name the code refers to that may be a class of the file's own package, which needs no
    /// import: the node's text, or the text of this field when it is a plain `identifier` (Java's
    /// `Price` in `new Price()` or `Price.of(…)`).
    Reference(Option<&'static str>),
}

/// The ecosystem rules that turn an import into a file of the repository or an external package.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum Resolver {
    JavaScript,
    Python,
    Go,
    Rust,
    Java,
    Ruby,
}

/// Which functions are exported and how they are documented.
pub struct Docs {
    /// Kinds that wrap a function into its declaration (`export const f = () => …`): a doc comment
    /// precedes the outermost.
    pub wrappers: &'static [&'static str],
    /// Sibling kinds that may stand between a doc comment and the declaration (decorators,
    /// attributes).
    pub skipped: &'static [&'static str],
    /// Prefixes of a doc comment (`/**`, `///`); empty when any adjacent comment documents.
    pub prefixes: &'static [&'static str],
    /// Whether a string as the first statement of the body documents the function (docstrings).
    pub docstring: bool,
    pub exports: Exports,
}

/// How a language marks a function as part of its public interface. A function nested in another
/// is never exported.
pub enum Exports {
    /// Inside an export statement of this kind, reached through the wrappers and these containers
    /// (class bodies), unless a child of kind `modifier` reads one of `hidden` or the name starts
    /// with `#`.
    Statement {
        kind: &'static str,
        containers: &'static [&'static str],
        modifier: &'static str,
        hidden: &'static [&'static str],
    },
    /// A child of kind `modifier` whose text holds the word `word` (`pub`, `public`).
    Modifier {
        modifier: &'static str,
        word: &'static str,
    },
    /// A name that starts with an uppercase letter (Go).
    Capitalized,
    /// A name that does not start with an underscore (Python).
    Unprefixed,
    /// Unless the last bare `private` or `protected` call before it in its body says otherwise
    /// (Ruby).
    Sections {
        hidden: &'static [&'static str],
        shown: &'static [&'static str],
    },
}

/// No naming fallbacks: functions are named by their `name` field alone.
pub const PLAIN_NAMING: Naming = Naming {
    parents: &[],
    qualifiers: &[],
    receiver: None,
};
