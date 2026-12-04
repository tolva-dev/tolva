//! The names a file exports again from other modules: JavaScript's `export { a, b as c } from`,
//! Rust's top-level `pub use a::B` and `pub mod a;`, and the `from … import` names of a Python
//! `__init__.py`. Everything a glob re-exports (`export *`, `pub use a::*`, `import *`) is `*`.

use super::report::Reexported;
use crate::tree::{children, text};
use tree_sitter::Node;

pub const GLOB: &str = "*";

/// Each name with the one-based line of its statement.
type Names = Vec<(String, usize)>;

/// The names `root`, the tree of `path` in the language `language`, exports again, by line.
pub fn reexported(path: &str, language: &str, root: Node, source: &[u8]) -> Vec<Reexported> {
    let read: fn(Node, &[u8]) -> Names = match language {
        "javascript" | "typescript" | "tsx" => javascript,
        "rust" => rust,
        "python" if path == "__init__.py" || path.ends_with("/__init__.py") => python,
        _ => return Vec::new(),
    };
    let mut names: Vec<Reexported> = children(root)
        .into_iter()
        .flat_map(|node| read(node, source))
        .map(|(name, line)| Reexported { name, line })
        .collect();
    names.sort_by(|a, b| (a.line, &a.name).cmp(&(b.line, &b.name)));
    let mut seen = std::collections::HashSet::new();
    names.retain(|each| seen.insert(each.name.clone()));
    names
}

/// `export { a, b as c } from '…'`, `export * as ns from '…'`, and `export * from '…'`.
fn javascript(node: Node, source: &[u8]) -> Names {
    if node.kind() != "export_statement" || node.child_by_field_name("source").is_none() {
        return Vec::new();
    }
    let parts = children(node);
    let clause = parts.iter().find(|part| part.kind() == "export_clause");
    let namespace = parts.iter().find(|part| part.kind() == "namespace_export");
    match (clause, namespace) {
        (Some(clause), _) => children(*clause)
            .into_iter()
            .filter(|each| each.kind() == "export_specifier")
            .filter_map(|each| {
                let name = each
                    .child_by_field_name("alias")
                    .or_else(|| each.child_by_field_name("name"))?;
                Some((text(name, source).to_string(), line(node)))
            })
            .collect(),
        (None, Some(namespace)) => namespace
            .named_child(0)
            .map_or_default(|name| vec![(unquoted(text(name, source)), line(node))]),
        (None, None) => vec![(GLOB.to_string(), line(node))],
    }
}

/// A top-level `pub use` (each name it brings, or its alias) and `pub mod a;`.
fn rust(node: Node, source: &[u8]) -> Names {
    let public = children(node)
        .iter()
        .any(|child| child.kind() == "visibility_modifier" && text(*child, source) == "pub");
    if !public {
        return Vec::new();
    }
    let names = match node.kind() {
        "use_declaration" => node
            .child_by_field_name("argument")
            .map_or_default(|argument| use_names(argument, source)),
        "mod_item" if node.child_by_field_name("body").is_none() => node
            .child_by_field_name("name")
            .map_or_default(|name| vec![text(name, source).to_string()]),
        _ => Vec::new(),
    };
    names.into_iter().map(|name| (name, line(node))).collect()
}

/// The names a use tree binds: the last segment of each path, an alias in its place, `*` for a
/// glob, and the prefix's last segment for `self`.
fn use_names(node: Node, source: &[u8]) -> Vec<String> {
    match node.kind() {
        "use_list" => node
            .named_children(&mut node.walk())
            .flat_map(|child| use_names(child, source))
            .collect(),
        "scoped_use_list" => {
            let prefix = node
                .child_by_field_name("path")
                .map(|path| last(text(path, source)));
            node.child_by_field_name("list")
                .map_or_default(|list| use_names(list, source))
                .into_iter()
                .map(|name| match (&prefix, name.as_str()) {
                    (Some(prefix), "self") => prefix.clone(),
                    _ => name,
                })
                .collect()
        }
        "use_as_clause" => node
            .child_by_field_name("alias")
            .map_or_default(|alias| vec![text(alias, source).to_string()]),
        "use_wildcard" => vec![GLOB.to_string()],
        _ => vec![last(text(node, source))],
    }
}

/// `from a import b, c as d` and `from a import *`, outside functions and classes.
fn python(node: Node, source: &[u8]) -> Names {
    match node.kind() {
        "import_from_statement" => python_names(node, source)
            .into_iter()
            .map(|name| (name, line(node)))
            .collect(),
        "if_statement" | "try_statement" | "block" | "else_clause" | "except_clause"
        | "finally_clause" | "elif_clause" => children(node)
            .into_iter()
            .flat_map(|child| python(child, source))
            .collect(),
        _ => Vec::new(),
    }
}

fn python_names(node: Node, source: &[u8]) -> Vec<String> {
    if children(node)
        .iter()
        .any(|child| child.kind() == "wildcard_import")
    {
        return vec![GLOB.to_string()];
    }
    node.children_by_field_name("name", &mut node.walk())
        .map(|name| match name.kind() {
            "aliased_import" => name.child_by_field_name("alias").unwrap_or(name),
            _ => name,
        })
        .map(|name| last(text(name, source)))
        .collect()
}

/// The last segment of a path (`a::b::C` is `C`, `a.b` is `b`).
fn last(path: &str) -> String {
    path.rsplit(['.', ':'])
        .next()
        .unwrap_or(path)
        .trim()
        .to_string()
}

fn unquoted(name: &str) -> String {
    name.trim_matches(|c| matches!(c, '"' | '\'')).to_string()
}

fn line(node: Node) -> usize {
    node.start_position().row + 1
}
