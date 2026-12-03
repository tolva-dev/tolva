//! Test cases: calls with a block (`it('…', () => …)`) or marked or prefixed functions, each with
//! its assertions, skips, focus, sleeps, and conditionals.

use super::calls::matches;
use super::tables::Markers;
use super::{Scan, TestCase};
use crate::language::Role;
use crate::tree::{children, rows, text, traverse};
use std::ops::Range;
use tree_sitter::Node;

/// A test case and the bytes it spans.
pub struct Found {
    pub test: TestCase,
    pub span: Range<usize>,
}

pub fn cases(root: Node, scan: &Scan) -> Vec<Found> {
    let mut found: Vec<Found> = traverse(root, |node| children(*node))
        .filter_map(|node| call_case(node, scan).or_else(|| function_case(node, scan)))
        .collect();
    found.sort_by(|a, b| {
        (a.test.start, a.test.end, &a.test.name).cmp(&(b.test.start, b.test.end, &b.test.name))
    });
    found
}

/// The bytes of modules marked `#[cfg(test)]`.
pub fn modules(root: Node, scan: &Scan) -> Vec<Range<usize>> {
    traverse(root, |node| children(*node))
        .filter(|node| node.is_named() && scan.table.tests.modules.contains(&node.kind()))
        .filter(|node| {
            markers(*node, scan, Markers::Attributes)
                .iter()
                .any(|each| each == "cfg(test)")
        })
        .map(|node| node.byte_range())
        .collect()
}

fn call_case(node: Node, scan: &Scan) -> Option<Found> {
    let tests = &scan.table.tests;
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
    let skipped = skipped_call || body.is_none() || in_suites(tests.skipped);
    let focused = matches(&callee, tests.focused) || in_suites(tests.focused);
    Some(found(
        node,
        names.join(" > "),
        body,
        skipped,
        focused,
        0,
        scan,
    ))
}

fn function_case(node: Node, scan: &Scan) -> Option<Found> {
    let tests = &scan.table.tests;
    if !node.is_named() || !tests.functions.contains(&node.kind()) {
        return None;
    }
    let marks = markers(node, scan, tests.markers);
    let marked = |patterns: &[&str]| marks.iter().filter(|mark| matches(mark, patterns)).count();
    if !(marked(tests.cases_marked) > 0 || is_prefixed(node, scan)) || marked(tests.helpers) > 0 {
        return None;
    }
    let skipped = marked(tests.skipped_marked) > 0;
    let asserting = marked(tests.asserting_marked);
    Some(found(
        node,
        scan.name_of(node),
        Some(node),
        skipped,
        false,
        asserting,
        scan,
    ))
}

fn is_prefixed(node: Node, scan: &Scan) -> bool {
    let tests = &scan.table.tests;
    let name = node
        .child_by_field_name("name")
        .map_or("", |name| text(name, scan.source));
    let parameters = node
        .child_by_field_name("parameters")
        .map_or("", |each| text(each, scan.source));
    tests.prefix.is_some_and(|prefix| name.starts_with(prefix))
        && tests
            .parameter
            .is_none_or(|parameter| parameters.contains(parameter))
}

fn found(
    node: Node,
    name: String,
    body: Option<Node>,
    skipped: bool,
    focused: bool,
    asserting: usize,
    scan: &Scan,
) -> Found {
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
            assertions: asserting
                + body.map_or(0, |body| {
                    crate::assertions::count(body, scan.source, scan.language.language.id)
                }),
            skipped: skipped || calls(tests.skips) + words > 0,
            focused,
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

/// The decorators, attributes, or annotations of a function, without `@` and arguments, `::` read
/// as `.`; Rust's `cfg(…)` keeps its arguments.
fn markers(node: Node, scan: &Scan, kind: Markers) -> Vec<String> {
    let source = scan.source;
    let nodes: Vec<Node> = match kind {
        Markers::None => Vec::new(),
        Markers::Decorators => node
            .parent()
            .filter(|parent| parent.kind() == "decorated_definition")
            .map_or_default(|parent| {
                children(parent)
                    .into_iter()
                    .filter(|each| each.kind() == "decorator")
                    .collect()
            }),
        Markers::Attributes => std::iter::successors(node.prev_sibling(), Node::prev_sibling)
            .filter(|each| scan.language.role(*each) != Some(Role::Comment))
            .take_while(|each| each.kind() == "attribute_item")
            .filter_map(|each| each.named_child(0))
            .collect(),
        Markers::Annotations => children(node)
            .into_iter()
            .filter(|each| each.kind() == "modifiers")
            .flat_map(children)
            .filter(|each| each.kind().contains("annotation"))
            .filter_map(|each| each.child_by_field_name("name"))
            .collect(),
    };
    nodes
        .into_iter()
        .map(|each| marker(text(each, source)))
        .collect()
}

fn marker(text: &str) -> String {
    let bare: String = text.trim_start_matches('@').split_whitespace().collect();
    let bare = bare.replace("::", ".");
    if bare.starts_with("cfg(") {
        bare
    } else {
        bare.split('(').next().unwrap_or_default().to_string()
    }
}
