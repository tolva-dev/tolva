//! Dependencies written in code rather than in an import: qualified paths and names of the file's
//! own package.

use crate::tree::text;
use tree_sitter::Node;

/// The path `node` spells when it starts with one of `roots`, is no prefix of a longer path, and
/// is outside every `outside` kind (`crate::a::f` in `crate::a::f()`).
pub fn qualified(node: Node, roots: &[&str], outside: &[&str], source: &[u8]) -> Option<String> {
    let prefix = node
        .parent()
        .is_some_and(|parent| parent.child_by_field_name("path") == Some(node));
    let excluded = std::iter::successors(node.parent(), Node::parent)
        .any(|each| outside.contains(&each.kind()));
    let path: String = text(node, source)
        .chars()
        .filter(|c| !c.is_whitespace())
        .collect();
    let root = path.split("::").next().unwrap_or_default();
    (!prefix && !excluded && roots.contains(&root)).then_some(path)
}

/// The name `node` refers to: its text, or the text of `field` when that is a plain identifier.
pub fn reference(node: Node, field: Option<&str>, source: &[u8]) -> Option<String> {
    let named = match field {
        None => Some(node),
        Some(field) => node
            .child_by_field_name(field)
            .filter(|child| child.kind() == "identifier"),
    }?;
    Some(text(named, source).to_string())
}
