//! Reading what a file imports from its syntax tree, as its language table says.

use super::classes::{Declared, declared};
use super::marks::type_only;
use super::references::{qualified, reference};
use super::syntax::{expand, package, unquote, wildcard};
use crate::collect::label;
use crate::language::{Import, Imports};
use crate::languages::{self, Compiled};
use crate::lines::LineMap;
use crate::report::FunctionMetrics;
use crate::timings::{Phase, time};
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
    pub classes: Vec<Declared>,
}

/// One import as written: the module it names, the names it takes from it, and the function or
/// keyword that imported it (`require_relative`, `mod`).
#[derive(Debug, Default, PartialEq, Eq)]
pub struct Raw {
    pub spec: String,
    pub names: Vec<String>,
    pub via: &'static str,
    /// Modules with a body around the import (Rust's `mod tests { … }`), which `super` leaves
    /// first.
    pub nesting: usize,
    /// Needed only for type checking (`import type`, under `if TYPE_CHECKING:`).
    pub type_only: bool,
    /// Written in code rather than imported (`crate::a::f()`, a class of the same package): an
    /// edge where it names a file, never external or unresolved.
    pub reference: bool,
    /// Exported again to the file's importers (Rust's `pub use`).
    pub reexport: bool,
}

/// Reads and parses one file; unsupported or unreadable files are left out.
pub fn parse(root: &Path, path: &Path) -> Option<Parsed> {
    let source = crate::read_source(path)?;
    parse_source(&label(root, path), &source)
}

/// Parses `source` as the language its `path` extension names.
pub fn parse_source(path: &str, source: &[u8]) -> Option<Parsed> {
    let language = languages::for_path(Path::new(path))?;
    let tree = language.parse(source)?;
    Some(of_tree(path, language, tree.root_node(), source))
}

/// What the parsed file `root` imports, exports, and declares.
pub fn of_tree(path: &str, language: &'static Compiled, root: Node, source: &[u8]) -> Parsed {
    let map = time(Phase::Lines, || LineMap::of(root, source, language));
    let nodes = crate::tree::walk(root, |_| true, |_| true);
    let functions = crate::sorted_functions(root, nodes, source, language, &map);
    time(Phase::Imports, || {
        parsed(path, language, root, source, &functions)
    })
}

fn parsed(
    path: &str,
    language: &'static Compiled,
    root: Node,
    source: &[u8],
    functions: &[FunctionMetrics],
) -> Parsed {
    let table = &language.language.imports;
    let nodes: Vec<Node> = traverse(root, |node| children(*node)).collect();
    Parsed {
        path: path.to_string(),
        language,
        imports: distinct_references(
            nodes
                .iter()
                .flat_map(|node| imports_of(*node, source, table))
                .collect(),
        ),
        package: table.package.and_then(|kind| package(&nodes, kind, source)),
        exported: exported(functions),
        classes: language
            .language
            .classes
            .as_ref()
            .map_or_default(|table| declared(&nodes, table, source, functions)),
    }
}

fn imports_of(node: Node, source: &[u8], table: &Imports) -> Vec<Raw> {
    table
        .nodes
        .iter()
        .filter(|(kind, _)| *kind == node.kind())
        .flat_map(|(_, import)| read(node, *import, source))
        .map(|raw| Raw {
            nesting: inline_modules(node, table.nodes),
            type_only: type_only(node, table.type_only, source),
            reexport: table.reexport.is_some_and(|kind| has_child(node, kind)),
            ..raw
        })
        .collect()
}

fn has_child(node: Node, kind: &str) -> bool {
    children(node).iter().any(|child| child.kind() == kind)
}

/// The imports with each reference once: a class is named many times in its file.
fn distinct_references(raws: Vec<Raw>) -> Vec<Raw> {
    let mut seen = std::collections::HashSet::new();
    raws.into_iter()
        .filter(|raw| !raw.reference || seen.insert((raw.spec.clone(), raw.nesting)))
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
        Import::Qualified { roots, outside } => qualified(node, roots, outside, source)
            .map(referenced)
            .into_iter()
            .collect(),
        Import::Reference(field) => reference(node, field, source)
            .map(referenced)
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
        ..Raw::default()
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
        via,
        ..Raw::default()
    }
}

fn referenced(spec: String) -> Raw {
    Raw {
        spec,
        reference: true,
        ..Raw::default()
    }
}

/// Names of the exported functions, as the documentation metrics mark them.
fn exported(functions: &[FunctionMetrics]) -> Vec<String> {
    let mut names: Vec<String> = functions
        .iter()
        .filter(|function| function.exported)
        .map(|function| function.name.clone())
        .collect();
    names.sort();
    names.dedup();
    names
}
