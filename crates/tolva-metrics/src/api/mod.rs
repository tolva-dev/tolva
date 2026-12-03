//! The API surface: the signature of every named function and method outside other functions,
//! with whether it is exported, and the files each file exports again, from which tolva tells the
//! public API apart when it compares the base and head of a change.

mod owners;
mod params;
mod report;
mod tables;

pub use report::{API_SCHEMA_VERSION, ApiFile, ApiReport, Param, Signature};

use crate::collect::label;
use crate::docs::Exported;
use crate::functions::{is_function, name};
use crate::language::Role;
use crate::languages::{self, Compiled};
use crate::tree::{children, text, traverse};
use rayon::prelude::*;
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use tables::{Signatures, table};
use tree_sitter::Node;

const ANONYMOUS: &str = "(anonymous)";

/// The signatures of `files`, labeled relative to `root`; unreadable files are left out.
pub fn api(root: &Path, files: &[PathBuf]) -> ApiReport {
    let mut reexports: HashMap<String, Vec<String>> = crate::graph::reexports(root, files)
        .into_iter()
        .map(|(path, targets)| (path, targets.into_iter().collect()))
        .collect();
    let mut files: Vec<ApiFile> = files
        .par_iter()
        .filter_map(|path| api_file(root, path))
        .collect::<Vec<_>>()
        .into_iter()
        .map(|file| ApiFile {
            reexports: reexports.remove(&file.path).unwrap_or_default(),
            ..file
        })
        .filter(|file| !file.signatures.is_empty() || !file.reexports.is_empty())
        .collect();
    files.sort_by(|a, b| a.path.cmp(&b.path));
    ApiReport {
        schema: API_SCHEMA_VERSION,
        files,
    }
}

/// Reads one file's signatures, labeled relative to `root`.
pub fn api_file(root: &Path, path: &Path) -> Option<ApiFile> {
    let source = std::fs::read(path)
        .inspect_err(|error| eprintln!("tolva-metrics: skipping {}: {error}", path.display()))
        .ok()?;
    api_source(&label(root, path), &source)
}

/// The signatures of `source` as the language its `path` extension names.
pub fn api_source(path: &str, source: &[u8]) -> Option<ApiFile> {
    let language = languages::for_path(Path::new(path))?;
    let table = table(language.language.id)?;
    let tree = language.parse(source)?;
    let root = tree.root_node();
    let exported = Exported::of(root, source, language);
    let file = File {
        source,
        language,
        table,
        exported,
    };
    let mut signatures: Vec<Signature> = traverse(root, |node| children(*node))
        .filter(|node| is_function(*node, language) && !nested(*node, language))
        .filter_map(|node| file.signature(node))
        .collect();
    signatures.sort_by(|a, b| (a.line, &a.name).cmp(&(b.line, &b.name)));
    Some(ApiFile {
        path: path.to_string(),
        language: language.language.id.to_string(),
        signatures,
        reexports: Vec::new(),
    })
}

struct File<'f> {
    source: &'f [u8],
    language: &'f Compiled,
    table: &'f Signatures,
    exported: Exported<'f>,
}

impl File<'_> {
    fn signature(&self, node: Node) -> Option<Signature> {
        let (source, table) = (self.source, self.table);
        let base = name(node, source, self.language);
        let base = base.rsplit("::").next().unwrap_or(&base);
        if base == ANONYMOUS {
            return None;
        }
        let owners = owners::owners(node, source, table);
        Some(Signature {
            name: [owners.as_slice(), &[base.to_string()]].concat().join("."),
            kind: if owners.is_empty() {
                "function"
            } else {
                "method"
            }
            .to_string(),
            line: node.start_position().row + 1,
            exported: self.exported.exports(node, source, self.language),
            visibility: visibility(node, source, table),
            params: params::params(node, source, table),
            returns: params::returns(node, source, table),
        })
    }
}

/// Inside another function, where nothing is part of the interface.
fn nested(node: Node, language: &Compiled) -> bool {
    std::iter::successors(node.parent(), Node::parent)
        .any(|each| language.role(each) == Some(Role::Function))
}

/// The visibility written on the function, as its language table reads it.
fn visibility(node: Node, source: &[u8], table: &Signatures) -> String {
    let Some((kind, words)) = table.visibility else {
        return String::new();
    };
    children(node)
        .into_iter()
        .filter(|child| child.kind() == kind)
        .find_map(|child| {
            let written = text(child, source);
            match words {
                [] => Some(written.to_string()),
                _ => written
                    .split_whitespace()
                    .find(|word| words.contains(word))
                    .map(str::to_string),
            }
        })
        .unwrap_or_default()
}
