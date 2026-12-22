//! Unreferenced private functions: functions only their file can call, whose name appears nowhere
//! else in it. Go is left out, since its unexported functions are shared by a package's files, and
//! so are Rust files that declare modules of their own, which may call them through `super::`.

mod rules;

use crate::docs::Exported;
use crate::smells::report::Smell;
use crate::smells::scan::Scan;
use crate::tree::text;
use rules::rule;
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

pub fn smells(root: Node, all: &[Node], nodes: &[Node], scan: &Scan) -> Vec<Smell> {
    let Some(is_private) = rule(scan.language.language.id) else {
        return Vec::new();
    };
    if scan.language.language.id == "rust" && declares_module_files(all) {
        return Vec::new();
    }
    let exported = Exported::of(root, scan.source, scan.language);
    let mut candidates = nodes
        .iter()
        .filter(|node| scan.is_function(**node))
        .filter(|node| is_private(**node, scan, &exported))
        .filter_map(|node| {
            let name = text(name_node(*node)?, scan.source);
            (!HOOKS.contains(&name)).then_some((*node, name))
        })
        .peekable();
    // Counting references reads the whole file; skip it when no function could be reported.
    if candidates.peek().is_none() {
        return Vec::new();
    }
    let references = references(all, scan.source);
    candidates
        .filter(|(_, name)| references.get(name).copied().unwrap_or(0) <= 1)
        .map(|(node, _)| scan.smell_of("unused-private", node, None))
        .collect()
}

/// Whether the file declares Rust modules in files of their own (`mod a;`), which may call its
/// private functions through `super::`.
fn declares_module_files(all: &[Node]) -> bool {
    all.iter()
        .any(|node| node.kind() == "mod_item" && node.child_by_field_name("body").is_none())
}

/// How often each name is written in the file: identifiers, symbols, and identifier-like strings.
fn references<'s>(all: &[Node], source: &'s [u8]) -> HashMap<&'s str, usize> {
    all.iter()
        .copied()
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
