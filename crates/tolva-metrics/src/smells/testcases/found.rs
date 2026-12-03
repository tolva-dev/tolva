//! A test case measured: its assertions, skips, sleeps, and conditionals.

use crate::language::Role;
use crate::smells::calls::matches;
use crate::smells::report::TestCase;
use crate::smells::scan::Scan;
use crate::tree::{children, rows, text, traverse};
use std::ops::Range;
use tree_sitter::Node;

/// A test case and the bytes it spans.
pub struct Found {
    pub test: TestCase,
    pub span: Range<usize>,
}

/// What a test case's declaration says of it: skipped, focused, and assertions of its markers.
pub struct Marks {
    pub skipped: bool,
    pub focused: bool,
    pub asserting: usize,
}

pub fn found(node: Node, name: String, body: Option<Node>, marks: &Marks, scan: &Scan) -> Found {
    let lines = rows(node);
    let inside: Vec<Node> =
        body.map_or_default(|body| traverse(body, |each| children(*each)).collect());
    let tests = &scan.table.tests;
    let calls = |patterns: &[&str]| {
        inside
            .iter()
            .filter(|each| {
                scan.is_call(**each)
                    && scan
                        .callee(**each)
                        .is_some_and(|callee| matches(&callee, patterns))
            })
            .count()
    };
    let words = inside
        .iter()
        .filter(|each| {
            each.kind() == "identifier"
                && is_statement(**each)
                && tests.skips.contains(&text(**each, scan.source))
        })
        .count();
    let conditionals = inside
        .iter()
        .filter(|each| matches!(scan.language.role(**each), Some(Role::If | Role::Structure)))
        .count();
    Found {
        test: TestCase {
            name,
            start: lines.start() + 1,
            end: lines.end() + 1,
            assertions: marks.asserting
                + body.map_or(0, |body| {
                    crate::assertions::count(body, scan.source, scan.language.language.id)
                }),
            skipped: marks.skipped || calls(tests.skips) + words > 0,
            focused: marks.focused,
            sleeps: calls(tests.sleeps),
            conditionals: if tests.conditionals { conditionals } else { 0 },
        },
        span: node.byte_range(),
    }
}

/// A bare word as a statement of its own (Ruby's `skip`), not a variable read in an expression.
fn is_statement(node: Node) -> bool {
    node.parent()
        .is_some_and(|parent| matches!(parent.kind(), "body_statement" | "block_body" | "then"))
}
