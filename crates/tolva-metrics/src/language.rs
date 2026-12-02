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
}

/// No naming fallbacks: functions are named by their `name` field alone.
pub const PLAIN_NAMING: Naming = Naming {
    parents: &[],
    qualifiers: &[],
    receiver: None,
};
