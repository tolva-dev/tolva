//! Which functions are private, per language.

use crate::docs::Exported;
use crate::language::Role;
use crate::smells::scan::Scan;
use crate::tree::{children, text};
use tree_sitter::Node;

pub type Private = fn(Node, &Scan, &Exported) -> bool;

pub fn rule(language: &str) -> Option<Private> {
    match language {
        "javascript" | "typescript" | "tsx" => Some(javascript),
        "python" => Some(|node, scan, _| python(node, scan)),
        "rust" => Some(|node, scan, _| rust(node, scan)),
        "java" => Some(|node, _, _| java(node)),
        "ruby" => Some(ruby),
        _ => None,
    }
}

/// A top-level function or `const` that is not exported, or a `private` or `#` method.
fn javascript(node: Node, scan: &Scan, exported: &Exported) -> bool {
    if node.kind() == "method_definition" {
        return children(node).iter().any(|child| {
            child.kind() == "accessibility_modifier" && text(*child, scan.source) == "private"
        }) || node
            .child_by_field_name("name")
            .is_some_and(|name| name.kind() == "private_property_identifier");
    }
    let declaration = match node.parent().map(|parent| parent.kind()) {
        Some("variable_declarator") => node.parent().and_then(|each| each.parent()),
        _ => Some(node),
    };
    declaration
        .and_then(|each| each.parent())
        .is_some_and(|each| each.kind() == "program")
        && !exported.exports(node, scan.source, scan.language)
}

/// A `_name` (not `__dunder__`) at the top level or in a class, without decorators.
fn python(node: Node, scan: &Scan) -> bool {
    let name = node
        .child_by_field_name("name")
        .map_or("", |name| text(name, scan.source));
    let outer = node.parent().and_then(|parent| match parent.kind() {
        "block" => parent.parent(),
        _ => Some(parent),
    });
    name.starts_with('_')
        && !(name.starts_with("__") && name.ends_with("__"))
        && outer.is_some_and(|outer| matches!(outer.kind(), "module" | "class_definition"))
}

/// No visibility, at a module's top level or in an inherent `impl`, without attributes.
fn rust(node: Node, scan: &Scan) -> bool {
    let container = node.parent();
    let owner = container.and_then(|each| each.parent());
    let placed = match (container.map(|each| each.kind()), owner) {
        (Some("source_file"), _) => true,
        (Some("declaration_list"), Some(owner)) => {
            owner.kind() == "mod_item"
                || (owner.kind() == "impl_item" && owner.child_by_field_name("trait").is_none())
        }
        _ => false,
    };
    let attributed = std::iter::successors(node.prev_sibling(), Node::prev_sibling)
        .find(|each| scan.language.role(*each) != Some(Role::Comment))
        .is_some_and(|each| each.kind() == "attribute_item");
    placed
        && !attributed
        && !children(node)
            .iter()
            .any(|child| child.kind() == "visibility_modifier")
}

/// A `private` method without annotations.
fn java(node: Node) -> bool {
    node.kind() == "method_declaration"
        && children(node)
            .into_iter()
            .find(|child| child.kind() == "modifiers")
            .is_some_and(|modifiers| {
                let kinds: Vec<&str> = children(modifiers)
                    .iter()
                    .map(tree_sitter::Node::kind)
                    .collect();
                kinds.contains(&"private") && !kinds.iter().any(|kind| kind.contains("annotation"))
            })
}

/// A method under `private` or `protected`, outside other methods.
fn ruby(node: Node, scan: &Scan, exported: &Exported) -> bool {
    node.kind() == "method"
        && !std::iter::successors(node.parent(), Node::parent).any(|each| scan.is_function(each))
        && !exported.exports(node, scan.source, scan.language)
}
