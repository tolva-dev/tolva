//! Reading a function's parameters and declared return type as written.

use super::report::Param;
use super::tables::Signatures;
use crate::tree::text;
use tree_sitter::Node;

/// The parameters of `function`, one per declared name (`a, b int` is two).
pub fn params(function: Node, source: &[u8], table: &Signatures) -> Vec<Param> {
    table
        .lists
        .iter()
        .find_map(|field| function.child_by_field_name(field))
        .map_or_default(|list| {
            if !is_list(list) {
                return declared(list, source, table);
            }
            named(list)
                .into_iter()
                .filter(|each| !table.skipped.contains(&each.kind()))
                .flat_map(|each| declared(each, source, table))
                .collect()
        })
}

/// The return type written after the parameters, without its `:` or `->`.
pub fn returns(function: Node, source: &[u8], table: &Signatures) -> Option<String> {
    let node = function.child_by_field_name(table.returns?)?;
    Some(clean_type(text(node, source)))
}

/// Whether `node` lists parameters rather than being one (a bare arrow function parameter).
fn is_list(node: Node) -> bool {
    node.kind().contains("parameters") || node.kind() == "parameter_list"
}

/// One parameter node as the names it declares, sharing its type and marks.
fn declared(node: Node, source: &[u8], table: &Signatures) -> Vec<Param> {
    let rest = is_rest(node, table);
    let optional = table.optional.contains(&node.kind())
        || ["value", "right"]
            .iter()
            .any(|field| node.child_by_field_name(field).is_some());
    let type_text = node
        .child_by_field_name("type")
        .map(|each| clean_type(text(each, source)));
    let param = |name: String| Param {
        name,
        type_text: type_text.clone(),
        optional,
        rest,
    };
    let names: Vec<String> = node
        .children_by_field_name("name", &mut node.walk())
        .map(|name| bare(text(name, source)))
        .collect();
    match names.as_slice() {
        [] if is_pattern(node, table) => vec![param(bare(text(node, source)))],
        [] => vec![param(name_of(node, source))],
        _ => names.into_iter().map(param).collect(),
    }
}

/// A destructuring pattern as the parameter itself (`{ page, size }`), named by its text.
fn is_pattern(node: Node, table: &Signatures) -> bool {
    node.kind().ends_with("_pattern") && !table.rest.contains(&node.kind())
}

fn is_rest(node: Node, table: &Signatures) -> bool {
    table.rest.contains(&node.kind())
        || named(node)
            .iter()
            .any(|child| table.rest.contains(&child.kind()))
}

/// A parameter without a `name` field: its pattern, else its last named child besides its type
/// (`self` of `&mut self`), else its text when it is a leaf; empty for a type alone (Go's `int`).
fn name_of(node: Node, source: &[u8]) -> String {
    let typed = node.child_by_field_name("type");
    let inner = ["pattern", "left"]
        .iter()
        .find_map(|field| node.child_by_field_name(field))
        .or_else(|| named(node).into_iter().rfind(|child| Some(*child) != typed));
    match (inner, typed, node.named_child_count()) {
        (Some(inner), _, _) => bare(text(inner, source)),
        (None, None, 0) => bare(text(node, source)),
        _ => String::new(),
    }
}

/// A name without the marks of rest, splat, or block parameters.
fn bare(name: &str) -> String {
    name.trim_start_matches(['.', '*', '&']).to_string()
}

/// A type as written, without the `:` of an annotation and with whitespace runs as one space.
fn clean_type(written: &str) -> String {
    let trimmed = written.trim_start_matches(':').trim();
    trimmed.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn named(node: Node) -> Vec<Node> {
    node.named_children(&mut node.walk()).collect()
}
