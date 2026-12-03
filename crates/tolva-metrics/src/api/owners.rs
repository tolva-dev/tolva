//! The declarations that own a method: classes, impls, traits, modules, or a Go receiver.

use super::tables::Signatures;
use crate::tree::text;
use tree_sitter::Node;

/// The names of the declarations around `function`, outermost first, then its receiver's type.
pub fn owners(function: Node, source: &[u8], table: &Signatures) -> Vec<String> {
    let mut names: Vec<String> = std::iter::successors(function.parent(), Node::parent)
        .filter_map(|each| owner_name(each, source, table))
        .collect();
    names.reverse();
    names.extend(receiver(function, source, table));
    names
}

fn owner_name(node: Node, source: &[u8], table: &Signatures) -> Option<String> {
    let (_, field) = table.owners.iter().find(|(kind, _)| *kind == node.kind())?;
    node.child_by_field_name(field)
        .map(|name| type_name(text(name, source)))
}

/// The type of the receiver's first parameter (`(c *Cart)` is `Cart`).
fn receiver(function: Node, source: &[u8], table: &Signatures) -> Option<String> {
    let list = function.child_by_field_name(table.receiver?)?;
    let first = list.named_child(0)?;
    let written = first.child_by_field_name("type").unwrap_or(first);
    Some(type_name(text(written, source)))
}

/// A type without pointers, references, and generic arguments (`*Cart[T]` is `Cart`).
fn type_name(written: &str) -> String {
    let trimmed = written.trim_start_matches(['*', '&']).trim();
    trimmed
        .split(['<', '['])
        .next()
        .unwrap_or(trimmed)
        .trim()
        .to_string()
}
