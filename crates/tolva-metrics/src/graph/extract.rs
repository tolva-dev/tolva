//! Reading what a file imports from its syntax tree, as its language table says.

use super::syntax::{expand, package, unquote, wildcard};
use crate::collect::label;
use crate::language::Import;
use crate::languages::{self, Compiled};
use crate::tree::{children, text, traverse};
use std::path::Path;
use tree_sitter::Node;

/// One file with what it imports, before resolution.
pub struct Parsed {
    pub path: String,
    pub language: &'static Compiled,
    pub imports: Vec<Raw>,
    /// The package the file declares (Java).
    pub package: Option<String>,
    /// Names of its exported functions, sorted and distinct.
    pub exported: Vec<String>,
}

/// One import as written: the module it names, the names it takes from it, and the function or
/// keyword that imported it (`require_relative`, `mod`).
#[derive(Debug, PartialEq, Eq)]
pub struct Raw {
    pub spec: String,
    pub names: Vec<String>,
    pub via: &'static str,
    /// Modules with a body around the import (Rust's `mod tests { … }`), which `super` leaves
    /// first.
    pub nesting: usize,
}

/// Reads and parses one file; unsupported or unreadable files are left out.
pub fn parse(root: &Path, path: &Path) -> Option<Parsed> {
    let source = std::fs::read(path)
        .inspect_err(|error| eprintln!("tolva-metrics: skipping {}: {error}", path.display()))
        .ok()?;
    parse_source(&label(root, path), &source)
}

/// Parses `source` as the language its `path` extension names.
pub fn parse_source(path: &str, source: &[u8]) -> Option<Parsed> {
    let language = languages::for_path(Path::new(path))?;
    let tree = language.parse(source)?;
    let root = tree.root_node();
    let table = &language.language.imports;
    let nodes: Vec<Node> = traverse(root, |node| children(*node)).collect();
    Some(Parsed {
        path: path.to_string(),
        language,
        imports: nodes
            .iter()
            .flat_map(|node| imports_of(*node, source, table.nodes))
            .collect(),
        package: table.package.and_then(|kind| package(&nodes, kind, source)),
        exported: exported(path, source),
    })
}

fn imports_of(node: Node, source: &[u8], table: &[(&str, Import)]) -> Vec<Raw> {
    let nesting = inline_modules(node, table);
    table
        .iter()
        .filter(|(kind, _)| *kind == node.kind())
        .flat_map(|(_, import)| read(node, *import, source))
        .map(|raw| Raw { nesting, ..raw })
        .collect()
}

/// The module declarations with a body around `node`.
fn inline_modules(node: Node, table: &[(&str, Import)]) -> usize {
    std::iter::successors(node.parent(), Node::parent)
        .filter(|each| each.child_by_field_name("body").is_some())
        .filter(|each| table.contains(&(each.kind(), Import::Module)))
        .count()
}

fn read(node: Node, import: Import, source: &[u8]) -> Vec<Raw> {
    match import {
        Import::Source(field) => node
            .child_by_field_name(field)
            .map(|target| raw(unquote(text(target, source)), ""))
            .into_iter()
            .collect(),
        Import::Call(functions) => call(node, functions, source).into_iter().collect(),
        Import::Path(field) => targets(node, field)
            .iter()
            .flat_map(|target| expand(*target, source))
            .map(|spec| raw(wildcard(node, spec), ""))
            .collect(),
        Import::From { module, names } => from(node, module, names, source).into_iter().collect(),
        Import::Module => (node.child_by_field_name("body").is_none())
            .then(|| node.child_by_field_name("name"))
            .flatten()
            .map(|name| raw(text(name, source).to_string(), "mod"))
            .into_iter()
            .collect(),
    }
}

/// A call to one of `functions` with a string as its first argument.
fn call(node: Node, functions: &'static [&'static str], source: &[u8]) -> Option<Raw> {
    let function = node
        .child_by_field_name("function")
        .or_else(|| node.child_by_field_name("method"))?;
    let via = functions
        .iter()
        .find(|name| **name == text(function, source))?;
    let argument = node.child_by_field_name("arguments")?.named_child(0)?;
    argument
        .kind()
        .contains("string")
        .then(|| raw(unquote(text(argument, source)), via))
}

/// `from module import a, b`; the names a wildcard imports are unknown.
fn from(node: Node, module: &str, names: &str, source: &[u8]) -> Option<Raw> {
    let spec = text(node.child_by_field_name(module)?, source).to_string();
    let names = node
        .children_by_field_name(names, &mut node.walk())
        .map(|name| expand(name, source).concat())
        .collect();
    Some(Raw {
        spec,
        names,
        via: "",
        nesting: 0,
    })
}

/// The nodes in `field`, or the first named child with a trailing `*` sibling (`import a.*`).
fn targets<'t>(node: Node<'t>, field: Option<&str>) -> Vec<Node<'t>> {
    match field {
        Some(field) => node
            .children_by_field_name(field, &mut node.walk())
            .collect(),
        None => node.named_child(0).into_iter().collect(),
    }
}

fn raw(spec: String, via: &'static str) -> Raw {
    Raw {
        spec,
        names: Vec::new(),
        via,
        nesting: 0,
    }
}

/// Names of the exported functions, as the documentation metrics mark them.
fn exported(path: &str, source: &[u8]) -> Vec<String> {
    let mut names: Vec<String> = crate::analyze_source(path, source)
        .map_or_default(|file| file.functions)
        .into_iter()
        .filter(|function| function.exported)
        .map(|function| function.name)
        .collect();
    names.sort();
    names.dedup();
    names
}
