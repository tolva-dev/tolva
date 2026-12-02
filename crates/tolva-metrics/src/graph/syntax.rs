//! Reading module paths out of import nodes.

use crate::tree::text;
use tree_sitter::Node;

/// The paths a node names, with use lists expanded (`a::{b, c::d}` is `a::b` and `a::c::d`) and
/// aliases dropped.
pub fn expand(node: Node, source: &[u8]) -> Vec<String> {
    match node.kind() {
        "use_list" => node
            .named_children(&mut node.walk())
            .flat_map(|child| expand(child, source))
            .collect(),
        "scoped_use_list" => scoped(node, source),
        "use_as_clause" | "aliased_import" => node
            .child_by_field_name("path")
            .or_else(|| node.child_by_field_name("name"))
            .map_or_default(|path| expand(path, source)),
        _ => vec![text(node, source).to_string()],
    }
}

/// `path::{a, self}` as `path::a` and `path`.
fn scoped(node: Node, source: &[u8]) -> Vec<String> {
    let prefix = node
        .child_by_field_name("path")
        .map(|path| text(path, source));
    let items = node
        .child_by_field_name("list")
        .map_or_default(|list| expand(list, source));
    items
        .into_iter()
        .map(|item| match (prefix, item.as_str()) {
            (Some(prefix), "self") => prefix.to_string(),
            (Some(prefix), _) => format!("{prefix}::{item}"),
            (None, _) => item,
        })
        .collect()
}

/// `spec.*` when the import node ends with a wildcard (`import a.b.*;`).
pub fn wildcard(node: Node, spec: String) -> String {
    let mut cursor = node.walk();
    let star = node
        .children(&mut cursor)
        .any(|child| child.kind() == "asterisk");
    if star { format!("{spec}.*") } else { spec }
}

/// The name in the first node of `kind` (`package a.b;`).
pub fn package(nodes: &[Node], kind: &str, source: &[u8]) -> Option<String> {
    let declaration = nodes.iter().find(|node| node.kind() == kind)?;
    declaration
        .named_child(0)
        .map(|name| text(name, source).to_string())
}

/// A string literal's content without its quotes.
pub fn unquote(literal: &str) -> String {
    literal
        .trim_matches(|c| matches!(c, '"' | '\'' | '`'))
        .to_string()
}
