//! Exception handlers that swallow: empty ones, and catch-alls that neither throw again nor log.

use super::report::Smell;
use super::scan::Scan;
use super::tables::Body;
use crate::language::Role;
use crate::tree::{children, traverse};
use tree_sitter::Node;

/// Callee words that report or rethrow an error, so a catch-all calling one handles it.
const HANDLING: &[&str] = &[
    "log", "warn", "error", "report", "print", "puts", "capture", "notify", "raise", "throw",
    "fail", "abort", "exit",
];

pub fn smells(nodes: &[Node], scan: &Scan) -> Vec<Smell> {
    nodes
        .iter()
        .filter_map(|node| handler_smell(*node, scan))
        .collect()
}

fn handler_smell(node: Node, scan: &Scan) -> Option<Smell> {
    let catches = &scan.table.catches;
    let body = catches
        .handlers
        .iter()
        .find(|(kind, _)| *kind == node.kind())
        .map(|(_, body)| body_of(node, *body))?;
    if body.is_none_or(|body| is_empty(body, scan)) && !has_comment(node, scan) {
        return Some(scan.smell("empty-catch", node, None, None));
    }
    let handled = body.is_some_and(|body| handles(body, scan));
    ((catches.catch_all)(node, scan.source) && !handled)
        .then(|| scan.smell("catch-all", node, None, None))
}

fn body_of(node: Node, body: Body) -> Option<Node> {
    match body {
        Body::Field(field) => node.child_by_field_name(field),
        Body::Child(kind) => children(node)
            .into_iter()
            .rfind(|child| child.kind() == kind),
    }
}

/// No statements: only braces or `pass`.
fn is_empty(body: Node, scan: &Scan) -> bool {
    children(body)
        .into_iter()
        .filter(tree_sitter::Node::is_named)
        .all(|child| scan.table.catches.empty.contains(&child.kind()))
}

fn has_comment(node: Node, scan: &Scan) -> bool {
    traverse(node, |each| children(*each))
        .any(|each| scan.language.role(each) == Some(Role::Comment))
}

/// Throws again, or calls something that logs or reports.
fn handles(body: Node, scan: &Scan) -> bool {
    traverse(body, |each| children(*each)).any(|each| {
        scan.table.catches.throws.contains(&each.kind())
            || (scan.is_call(each)
                && scan.callee(each).is_some_and(|callee| {
                    let callee = callee.to_lowercase();
                    HANDLING.iter().any(|word| callee.contains(word))
                }))
    })
}
