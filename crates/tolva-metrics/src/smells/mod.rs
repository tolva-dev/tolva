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
use crate::tree::descendants_where;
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
    let excluded = outermost(
        cases
            .iter()
            .map(|case| case.span.clone())
            .chain(testcases::modules(root, &scan))
            .collect(),
    );
    let nodes: Vec<Node> = descendants_where(root, |child| !inside(*child, &excluded))
        .filter(Node::is_named)
        .collect();
    Findings {
        smells: smells(root, &nodes, &scan),
        tests: cases.into_iter().map(|case| case.test).collect(),
    }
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

/// The spans no other span contains, ordered by start: syntax nodes nest or are apart, so these
/// never overlap.
fn outermost(mut spans: Vec<Range<usize>>) -> Vec<Range<usize>> {
    spans.sort_by(|a, b| a.start.cmp(&b.start).then(b.end.cmp(&a.end)));
    spans.into_iter().fold(Vec::new(), |mut kept, span| {
        if kept
            .last()
            .is_none_or(|last: &Range<usize>| span.end > last.end)
        {
            kept.push(span);
        }
        kept
    })
}

/// Whether `node` lies within one of `spans`, which [`outermost`] made apart and ordered.
fn inside(node: Node, spans: &[Range<usize>]) -> bool {
    let before = spans.partition_point(|span| span.start <= node.start_byte());
    before > 0 && node.end_byte() <= spans[before - 1].end
}
