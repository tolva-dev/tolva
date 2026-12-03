//! Boolean flag parameters: positional parameters typed or defaulted as booleans.

use super::report::Smell;
use super::scan::Scan;
use crate::tree::{children, text};
use tree_sitter::Node;

const BOOLEANS: &[&str] = &["true", "false", "True", "False"];

pub fn smells(nodes: &[Node], scan: &Scan) -> Vec<Smell> {
    nodes
        .iter()
        .filter(|node| scan.is_function(**node) && !is_setter(&scan.name_of(**node)))
        .flat_map(|function| {
            flags(*function, scan)
                .into_iter()
                .map(|name| scan.smell_of("flag-param", *function, Some(name)))
        })
        .collect()
}

/// The names of the function's positional boolean parameters.
fn flags(function: Node, scan: &Scan) -> Vec<String> {
    let Some(parameters) = function.child_by_field_name("parameters") else {
        return Vec::new();
    };
    children(parameters)
        .into_iter()
        .take_while(|each| !scan.table.flags.keyword_only.contains(&each.kind()))
        .filter(|each| is_flag(*each, scan))
        .flat_map(|each| names(each, scan))
        .collect()
}

fn is_flag(parameter: Node, scan: &Scan) -> bool {
    let flags = &scan.table.flags;
    let field = |pairs: &[(&str, &'static str)]| {
        pairs
            .iter()
            .filter(|(kind, _)| *kind == parameter.kind())
            .find_map(|(_, field)| parameter.child_by_field_name(field))
            .map(|node| text(node, scan.source))
    };
    field(flags.typed).is_some_and(|type_| flags.bools.contains(&bare_type(type_)))
        || field(flags.defaulted).is_some_and(|value| BOOLEANS.contains(&value))
}

/// A type without the annotation colon, references, and `mut`.
fn bare_type(type_: &str) -> &str {
    type_
        .trim_start_matches([':', '?', '&', ' '])
        .trim_start_matches("mut ")
        .trim()
}

/// The names a parameter declares: each of Go's `a, b bool`.
fn names(parameter: Node, scan: &Scan) -> Vec<String> {
    let named: Vec<String> = parameter
        .children_by_field_name("name", &mut parameter.walk())
        .map(|name| text(name, scan.source).to_string())
        .collect();
    if !named.is_empty() {
        return named;
    }
    parameter
        .child_by_field_name("pattern")
        .or_else(|| parameter.named_child(0))
        .map_or_default(|name| vec![text(name, scan.source).to_string()])
}

/// A setter takes its one value as a flag on purpose (`setEnabled`, `set_visible`).
fn is_setter(name: &str) -> bool {
    let base = name.rsplit(['.', ':']).next().unwrap_or(name);
    base.strip_prefix("set")
        .is_some_and(|rest| rest.starts_with(|c: char| c.is_uppercase() || c == '_'))
}
