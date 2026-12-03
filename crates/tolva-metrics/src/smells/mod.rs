//! Smells: code smells, security-sensitive patterns, and the test cases of test frameworks, found
//! per file with one table per language ([`tables`]).
//!
//! Code smells and security patterns are left out inside test cases and Rust's `#[cfg(test)]`
//! modules, so magic numbers and flags of tests do not count as product code.

mod calls;
mod catches;
mod flags;
mod numbers;
mod private;
mod security;
mod shapes;
mod tables;
mod testcases;

use crate::functions::name;
use crate::language::Role;
use crate::languages::Compiled;
use crate::tree::{children, traverse};
use serde::{Deserialize, Serialize};
use std::ops::Range;
use tables::Smells;
use tree_sitter::Node;

const ANONYMOUS: &str = "(anonymous)";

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

/// The smells and test cases of one file.
#[derive(Default)]
pub struct Findings {
    pub smells: Vec<Smell>,
    pub tests: Vec<TestCase>,
}

/// The smells and test cases of the syntax tree of `source`.
pub fn find(root: Node, source: &[u8], language: &Compiled) -> Findings {
    let Some(table) = tables::table(language.language.id) else {
        return Findings::default();
    };
    let scan = Scan {
        source,
        language,
        table,
    };
    let cases = testcases::cases(root, &scan);
    let excluded: Vec<Range<usize>> = cases
        .iter()
        .map(|case| case.span.clone())
        .chain(testcases::modules(root, &scan))
        .collect();
    let nodes: Vec<Node> = traverse(root, |node| {
        children(*node)
            .into_iter()
            .filter(|child| !inside(*child, &excluded))
    })
    .filter(Node::is_named)
    .collect();
    Findings {
        smells: scan.smells(root, &nodes),
        tests: cases.into_iter().map(|case| case.test).collect(),
    }
}

/// What finding smells reads of a file.
pub(crate) struct Scan<'f> {
    pub source: &'f [u8],
    pub language: &'f Compiled,
    pub table: &'static Smells,
}

impl Scan<'_> {
    fn smells(&self, root: Node, nodes: &[Node]) -> Vec<Smell> {
        let mut smells: Vec<Smell> = [
            catches::smells(nodes, self),
            shapes::smells(nodes, self),
            numbers::smells(nodes, self),
            flags::smells(nodes, self),
            private::smells(root, nodes, self),
            security::smells(nodes, self),
        ]
        .concat();
        smells.sort_by(|a, b| {
            (a.line, &a.kind, &a.function, &a.name).cmp(&(b.line, &b.kind, &b.function, &b.name))
        });
        smells
    }

    /// A smell at `node`, in the function enclosing it.
    pub fn smell(
        &self,
        kind: &str,
        node: Node,
        name: Option<String>,
        value: Option<usize>,
    ) -> Smell {
        let function = self.enclosing(node).map(|function| self.name_of(function));
        Smell {
            kind: kind.to_string(),
            line: node.start_position().row + 1,
            function,
            name,
            value,
        }
    }

    /// A smell of the function `function` itself.
    pub fn smell_of(&self, kind: &str, function: Node, name: Option<String>) -> Smell {
        Smell {
            kind: kind.to_string(),
            line: function.start_position().row + 1,
            function: Some(self.name_of(function)),
            name,
            value: None,
        }
    }

    pub fn is_function(&self, node: Node) -> bool {
        self.language.role(node) == Some(Role::Function)
    }

    pub fn name_of(&self, function: Node) -> String {
        name(function, self.source, self.language)
    }

    /// The nearest named function around `node`, else the nearest anonymous one.
    pub fn enclosing<'t>(&self, node: Node<'t>) -> Option<Node<'t>> {
        let functions: Vec<Node> = std::iter::successors(node.parent(), Node::parent)
            .filter(|each| self.is_function(*each))
            .collect();
        functions
            .iter()
            .find(|each| self.name_of(**each) != ANONYMOUS)
            .or(functions.first())
            .copied()
    }
}

fn inside(node: Node, spans: &[Range<usize>]) -> bool {
    spans
        .iter()
        .any(|span| span.start <= node.start_byte() && node.end_byte() <= span.end)
}
