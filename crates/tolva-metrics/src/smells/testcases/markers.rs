//! The markers of a function: decorators, attributes, or annotations.

use crate::language::Role;
use crate::smells::scan::Scan;
use crate::smells::tables::Markers;
use crate::tree::{children, text};
use tree_sitter::Node;

/// The decorators, attributes, or annotations of a function, without `@` and arguments, `::` read
/// as `.`; Rust's `cfg(…)` keeps its arguments.
pub fn markers(node: Node, scan: &Scan, kind: Markers) -> Vec<String> {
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
