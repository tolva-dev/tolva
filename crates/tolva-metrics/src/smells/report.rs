//! The smells and test cases of a file, as the JSON report has them.

use serde::{Deserialize, Serialize};

/// One smell: what it is, where, and in which function.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Smell {
    /// `empty-catch`, `catch-all`, `magic-number`, `long-condition`, `large-switch`,
    /// `deep-callback`, `flag-param`, `unused-private`, `dynamic-eval`, or `dynamic-import`.
    pub kind: String,
    /// One-based.
    pub line: usize,
    /// The function it is in, as the file's functions name it; none at the top level.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub function: Option<String>,
    /// What it is about: a number, a parameter, a callee.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    /// Its size: operands of a condition, arms of a switch, depth of callbacks.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub value: Option<usize>,
}

/// One test case of a test framework.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct TestCase {
    /// The enclosing suites' and its own description joined by ` > `, or its function's name.
    pub name: String,
    /// First line, one-based.
    pub start: usize,
    /// Last line, one-based and inclusive.
    pub end: usize,
    pub assertions: usize,
    pub skipped: bool,
    pub focused: bool,
    pub sleeps: usize,
    pub conditionals: usize,
}
