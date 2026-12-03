//! Unreferenced private functions: functions only their file can call, whose name appears nowhere
//! else in it. Go is left out, since its unexported functions are shared by a package's files, and
//! so are Rust files that declare modules of their own, which may call them through `super::`.

use super::{Scan, Smell};
use crate::docs::Exported;
use crate::language::Role;
use crate::tree::{children, text, traverse};
use std::collections::HashMap;
use tree_sitter::Node;

/// Hooks a runtime calls by name.
const HOOKS: &[&str] = &[
    "main",
    "initialize",
    "method_missing",
    "respond_to_missing?",
    "initialize_copy",
    "writeObject",
    "readObject",
    "readObjectNoData",
    "writeReplace",
    "readResolve",
];

pub fn smells(root: Node, nodes: &[Node], scan: &Scan) -> Vec<Smell> {
    let Some(is_private) = rule(scan.language.language.id) else {
        return Vec::new();
    };
    if declares_module_files(root) {
        return Vec::new();
    }
    let exported = Exported::of(root, scan.source, scan.language);
    let references = references(root, scan.source);
    nodes
        .iter()
        .filter(|node| scan.is_function(**node))
        .filter(|node| is_private(**node, scan, &exported))
        .filter(|node| {
            name_node(**node).is_some_and(|name| {
                let name = text(name, scan.source);
                !HOOKS.contains(&name) && references.get(name).copied().unwrap_or(0) <= 1
            })
        })
        .map(|node| scan.smell_of("unused-private", *node, None))
        .collect()
}

type Private = fn(Node, &Scan, &Exported) -> bool;

fn rule(language: &str) -> Option<Private> {
    match language {
        "javascript" | "typescript" | "tsx" => Some(javascript),
        "python" => Some(|node, scan, _| python(node, scan)),
        "rust" => Some(|node, scan, _| rust(node, scan)),
        "java" => Some(|node, _, _| java(node)),
        "ruby" => Some(ruby),
        _ => None,
    }
}

/// Whether the file declares Rust modules in files of their own (`mod a;`), which may call its
/// private functions through `super::`.
fn declares_module_files(root: Node) -> bool {
    traverse(root, |node| children(*node))
        .any(|node| node.kind() == "mod_item" && node.child_by_field_name("body").is_none())
}

/// How often each name is written in the file: identifiers, symbols, and identifier-like strings.
fn references<'s>(root: Node, source: &'s [u8]) -> HashMap<&'s str, usize> {
    traverse(root, |node| children(*node))
        .filter(|node| node.is_named() && node.child_count() == 0)
        .filter(|node| {
            let kind = node.kind();
            kind.contains("identifier")
                || matches!(
                    kind,
                    "constant" | "simple_symbol" | "string_content" | "string_fragment"
                )
        })
        .map(|node| text(node, source).trim_start_matches(':'))
        .fold(HashMap::new(), |mut counts, name| {
            *counts.entry(name).or_insert(0) += 1;
            counts
        })
}

/// The node that names a function: its `name`, or the variable it is assigned to.
fn name_node(function: Node) -> Option<Node> {
    function.child_by_field_name("name").or_else(|| {
        function
            .parent()
            .filter(|parent| parent.kind() == "variable_declarator")
            .and_then(|parent| parent.child_by_field_name("name"))
    })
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
