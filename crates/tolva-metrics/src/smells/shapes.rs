//! Shapes that are hard to read: long conditions, large switches, and deeply nested callbacks.

use super::report::Smell;
use super::scan::Scan;
use crate::language::Role;
use crate::tree::{children, text, traverse};
use tree_sitter::Node;

/// The fewest operands of a reported condition: three logical operators.
pub const MIN_OPERANDS: usize = 4;
/// The fewest arms of a reported switch.
pub const MIN_ARMS: usize = 10;
/// The depth of anonymous functions within one another a callback is reported at.
pub const MIN_DEPTH: usize = 3;

pub fn smells(nodes: &[Node], scan: &Scan) -> Vec<Smell> {
    nodes
        .iter()
        .filter_map(|node| {
            condition(*node, scan)
                .or_else(|| switch(*node, scan))
                .or_else(|| callback(*node, scan))
        })
        .collect()
}

fn condition(node: Node, scan: &Scan) -> Option<Smell> {
    if !is_condition(node, scan) || outer(node).is_some_and(|parent| is_condition(parent, scan)) {
        return None;
    }
    let operands = operands(node, scan);
    (operands >= MIN_OPERANDS).then(|| scan.smell("long-condition", node, None, Some(operands)))
}

fn is_condition(node: Node, scan: &Scan) -> bool {
    scan.language.role(node) == Some(Role::Logical)
        && node
            .child_by_field_name("operator")
            .is_some_and(|operator| scan.table.conditions.contains(&text(operator, scan.source)))
}

/// The parent past parentheses.
fn outer(node: Node) -> Option<Node> {
    std::iter::successors(node.parent(), Node::parent)
        .find(|each| !each.kind().starts_with("parenthesized"))
}

fn operands(node: Node, scan: &Scan) -> usize {
    if is_condition(node, scan) {
        return ["left", "right"]
            .iter()
            .filter_map(|field| node.child_by_field_name(field))
            .map(|side| operands(side, scan))
            .sum();
    }
    if node.kind().starts_with("parenthesized") {
        children(node)
            .into_iter()
            .find(tree_sitter::Node::is_named)
            .map_or(1, |inner| operands(inner, scan))
    } else {
        1
    }
}

fn switch(node: Node, scan: &Scan) -> Option<Smell> {
    let (_, arms) = scan
        .table
        .switches
        .iter()
        .find(|(kind, _)| *kind == node.kind())?;
    let switches: Vec<&str> = scan.table.switches.iter().map(|(kind, _)| *kind).collect();
    let count = traverse(node, |each| {
        children(*each)
            .into_iter()
            .filter(|child| !switches.contains(&child.kind()))
    })
    .filter(|each| each.is_named() && arms.contains(&each.kind()))
    .count();
    (count >= MIN_ARMS).then(|| scan.smell("large-switch", node, None, Some(count)))
}

/// A callback at the reported depth, with the deepest nesting below it.
fn callback(node: Node, scan: &Scan) -> Option<Smell> {
    if !is_callback(node, scan) || depth(node, scan) != MIN_DEPTH {
        return None;
    }
    let deepest = traverse((node, MIN_DEPTH), |(each, depth)| {
        children(*each)
            .into_iter()
            .map(|child| (child, depth + usize::from(is_callback(child, scan))))
            .collect::<Vec<_>>()
    })
    .map(|(_, depth)| depth)
    .max()
    .unwrap_or(MIN_DEPTH);
    Some(scan.smell("deep-callback", node, None, Some(deepest)))
}

/// Callbacks from this one out to the nearest named function.
fn depth(node: Node, scan: &Scan) -> usize {
    std::iter::successors(Some(node), Node::parent)
        .take_while(|each| !scan.is_function(*each) || is_callback(*each, scan))
        .filter(|each| is_callback(*each, scan))
        .count()
}

/// An anonymous function, closure, or block.
fn is_callback(node: Node, scan: &Scan) -> bool {
    node.is_named()
        && scan.table.callbacks.contains(&node.kind())
        && (!scan.is_function(node) || scan.name_of(node) == super::scan::ANONYMOUS)
}
