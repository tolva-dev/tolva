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

/// The smells and test cases of the syntax tree of `source`, whose nodes `all` are as
/// `tree::all(root)` gives them.
pub fn find(root: Node, all: &[Node], source: &[u8], language: &Compiled) -> Findings {
    let Some(table) = tables::table(language.language.id) else {
        return Findings::default();
    };
    let scan = Scan {
        source,
        language,
        table,
    };
    let cases = testcases::cases(all, &scan);
    let excluded = Excluded::of(
        cases
            .iter()
            .map(|case| case.span.clone())
            .chain(testcases::modules(all, &scan))
            .collect(),
    );
    // A node inside an excluded span has all below it inside too; the root always stays.
    let nodes: Vec<Node> = all
        .iter()
        .copied()
        .filter(|node| node.is_named() && (*node == root || !excluded.holds(*node)))
        .collect();
    Findings {
        smells: smells(root, all, &nodes, &scan),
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
        testcases::cases(&crate::tree::all(root), &scan)
            .into_iter()
            .map(|case| case.test)
            .collect()
    })
}

fn smells(root: Node, all: &[Node], nodes: &[Node], scan: &Scan) -> Vec<Smell> {
    let mut smells: Vec<Smell> = [
        catches::smells(nodes, scan),
        shapes::smells(nodes, scan),
        numbers::smells(nodes, scan),
        flags::smells(nodes, scan),
        private::smells(root, all, nodes, scan),
        security::smells(nodes, scan),
    ]
    .concat();
    smells.sort_by(|a, b| {
        (a.line, &a.kind, &a.function, &a.name).cmp(&(b.line, &b.kind, &b.function, &b.name))
    });
    smells
}

/// The excluded spans, ordered to be searched rather than scanned for every node.
struct Excluded {
    /// Each span's start, ascending, with the furthest end of the spans up to it.
    reach: Vec<(usize, usize)>,
}

impl Excluded {
    fn of(mut spans: Vec<Range<usize>>) -> Self {
        spans.sort_by_key(|span| span.start);
        let reach = spans
            .into_iter()
            .scan(0, |furthest, span| {
                *furthest = span.end.max(*furthest);
                Some((span.start, *furthest))
            })
            .collect();
        Self { reach }
    }

    /// Whether one span holds all of `node`.
    fn holds(&self, node: Node) -> bool {
        let before = self
            .reach
            .partition_point(|(start, _)| *start <= node.start_byte());
        before > 0 && node.end_byte() <= self.reach[before - 1].1
    }
}
