//! Test cases declared by a call with a block: `it('…', () => …)`, `it '…' do … end`.

use super::found::{Found, Marks, found};
use crate::smells::calls::matches;
use crate::smells::scan::Scan;
use crate::tree::{children, text};
use tree_sitter::Node;

pub fn call_case(node: Node, scan: &Scan) -> Option<Found> {
    let tests = &scan.table.tests;
    // No callee matches an empty table, so skip reading one.
    if tests.cases.is_empty() {
        return None;
    }
    let callee = scan
        .is_call(node)
        .then(|| scan.base_callee(node))
        .flatten()?;
    if !matches(&callee, tests.cases) || within_case(node, scan) {
        return None;
    }
    let body = block(node, scan);
    let skipped_call = matches(&callee, tests.skipped);
    if body.is_none() && !skipped_call && !tests.pending_without_block {
        return None;
    }
    let suites = suites(node, scan);
    let mut names: Vec<String> = suites
        .iter()
        .map(|suite| description(*suite, scan))
        .collect();
    names.push(description(node, scan));
    let in_suites = |patterns: &[&str]| {
        suites.iter().any(|suite| {
            scan.base_callee(*suite)
                .is_some_and(|callee| matches(&callee, patterns))
        })
    };
    let marks = Marks {
        skipped: skipped_call || body.is_none() || in_suites(tests.skipped),
        focused: matches(&callee, tests.focused) || in_suites(tests.focused),
        asserting: 0,
    };
    Some(found(node, names.join(" > "), body, &marks, scan))
}

/// The block a test case call runs: its last function argument or block.
fn block<'t>(call: Node<'t>, scan: &Scan) -> Option<Node<'t>> {
    let blocks = scan.table.tests.blocks;
    let direct = children(call);
    let arguments = scan.arguments(call).map_or_default(children);
    direct
        .into_iter()
        .chain(arguments)
        .filter(|each| each.is_named() && blocks.contains(&each.kind()))
        .max_by_key(Node::start_byte)
}

/// Inside another test case call, as Ruby's `skip` in an example is.
fn within_case(node: Node, scan: &Scan) -> bool {
    std::iter::successors(node.parent(), Node::parent).any(|each| {
        scan.is_call(each)
            && scan
                .base_callee(each)
                .is_some_and(|callee| matches(&callee, scan.table.tests.cases))
    })
}

/// The suite calls around a test case, outermost first.
fn suites<'t>(node: Node<'t>, scan: &Scan) -> Vec<Node<'t>> {
    let mut suites: Vec<Node> = std::iter::successors(node.parent(), Node::parent)
        .filter(|each| scan.is_call(*each))
        .filter(|each| {
            scan.base_callee(*each)
                .is_some_and(|callee| matches(&callee, scan.table.tests.suites))
        })
        .collect();
    suites.reverse();
    suites
}

/// The description a call gives: its first argument, unquoted when it is a literal string.
fn description(call: Node, scan: &Scan) -> String {
    scan.argument_nodes(call).first().map_or_else(
        || "(anonymous)".to_string(),
        |first| {
            if scan.is_literal(*first) {
                scan.literal_text(*first)
            } else {
                text(*first, scan.source)
                    .split_whitespace()
                    .collect::<Vec<_>>()
                    .join(" ")
            }
        },
    )
}
