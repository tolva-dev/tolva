//! Whether a file parsed completely: without syntax errors, other than the ones the engine knows
//! a grammar behind its language to report on valid code, which it reads around.

use crate::tree::{children, traverse};
use tree_sitter::Node;

/// Parsed without syntax errors but the tolerated ones, so every signature of `root` was read.
pub fn complete(root: Node, source: &[u8]) -> bool {
    !root.has_error()
        || traverse(root, |node| children(*node))
            .filter(|node| node.is_error() || node.is_missing())
            .all(|node| tolerated(node, source))
}

/// The `type` of TypeScript's `export type * from` and `export type * as ns from`, which
/// tree-sitter-typescript does not parse: it wraps the keyword alone in an error and recovers the
/// rest of the statement, glob and source included.
fn tolerated(node: Node, source: &[u8]) -> bool {
    node.is_error()
        && node
            .parent()
            .is_some_and(|parent| parent.kind() == "export_statement")
        && node.utf8_text(source) == Ok("type")
        && node
            .next_sibling()
            .is_some_and(|next| matches!(next.kind(), "*" | "namespace_export"))
}
