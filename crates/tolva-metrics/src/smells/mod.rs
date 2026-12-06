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
pub mod report;
mod scan;
mod security;
mod shapes;
mod tables;
mod testcases;

use crate::languages::Compiled;
use crate::tree::{children, traverse};
use report::{Smell, TestCase};
use scan::Scan;
use std::ops::Range;
use tree_sitter::Node;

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
        smells: smells(root, &nodes, &scan),
        tests: cases.into_iter().map(|case| case.test).collect(),
    }
}

/// The test cases of the syntax tree of `source`, without looking for smells.
pub fn tests(root: Node, source: &[u8], language: &Compiled) -> Vec<TestCase> {
    tables::table(language.language.id).map_or_default(|table| {
        let scan = Scan {
            source,
            language,
            table,
        };
        testcases::cases(root, &scan)
            .into_iter()
            .map(|case| case.test)
            .collect()
    })
}

fn smells(root: Node, nodes: &[Node], scan: &Scan) -> Vec<Smell> {
    let mut smells: Vec<Smell> = [
        catches::smells(nodes, scan),
        shapes::smells(nodes, scan),
        numbers::smells(nodes, scan),
        flags::smells(nodes, scan),
        private::smells(root, nodes, scan),
        security::smells(nodes, scan),
    ]
    .concat();
    smells.sort_by(|a, b| {
        (a.line, &a.kind, &a.function, &a.name).cmp(&(b.line, &b.kind, &b.function, &b.name))
    });
    smells
}

fn inside(node: Node, spans: &[Range<usize>]) -> bool {
    spans
        .iter()
        .any(|span| span.start <= node.start_byte() && node.end_byte() <= span.end)
}
