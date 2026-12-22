//! The API surface: the signature of every named function and method outside other functions,
//! with whether it is exported, and the files each file exports again, from which tolva tells the
//! public API apart when it compares the base and head of a change.

mod complete;
mod owners;
mod params;
mod reexported;
mod report;
mod tables;

pub(crate) use complete::complete;
pub use report::{API_SCHEMA_VERSION, ApiFile, ApiReport, Param, Reexported, Signature};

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

/// The signatures of `files`, labeled relative to `root`; files the engine cannot read or parse
/// without errors (other than the tolerated ones) are listed as unmeasured, those it parsed kept with what it read of them.
pub fn api(root: &Path, files: &[PathBuf]) -> ApiReport {
    let mut reexports: HashMap<String, Vec<String>> = crate::graph::reexports(root, files)
        .into_iter()
        .map(|(path, targets)| (path, targets.into_iter().collect()))
        .collect();
    let read: Vec<Read> = files
        .par_iter()
        .filter_map(|path| api_file(root, path))
        .collect();
    let mut unmeasured: Vec<String> = read
        .iter()
        .filter(|each| !each.complete)
        .map(|each| each.path.clone())
        .collect();
    let mut files: Vec<ApiFile> = read
        .into_iter()
        .filter_map(|each| each.file)
        .map(|file| ApiFile {
            reexports: reexports.remove(&file.path).unwrap_or_default(),
            ..file
        })
        .filter(|file| {
            !file.signatures.is_empty() || !file.reexports.is_empty() || !file.reexported.is_empty()
        })
        .collect();
    files.sort_by(|a, b| a.path.cmp(&b.path));
    unmeasured.sort();
    ApiReport {
        schema: API_SCHEMA_VERSION,
        files,
        unmeasured,
    }
}

/// What the engine read of one file of a language with signatures.
#[derive(Debug, PartialEq)]
pub struct Read {
    pub path: String,
    /// Its signatures as far as it parsed; none when it could not be read.
    pub file: Option<ApiFile>,
    /// Read and parsed without syntax errors but the tolerated ones, so `file` holds every
    /// signature.
    pub complete: bool,
}

/// Reads one file's signatures, labeled relative to `root`; none for a language without them.
pub fn api_file(root: &Path, path: &Path) -> Option<Read> {
    let label = label(root, path);
    match std::fs::read(path) {
        Ok(source) => api_source(&label, &source),
        Err(error) => {
            signatures_of(path)?;
            eprintln!("tolva-metrics: skipping {}: {error}", path.display());
            Some(Read {
                path: label,
                file: None,
                complete: false,
            })
        }
    }
}

/// The signatures of `source` as the language its `path` extension names; none for a language
/// without signatures.
pub fn api_source(path: &str, source: &[u8]) -> Option<Read> {
    let (language, table) = signatures_of(Path::new(path))?;
    let tree = language.parse(source)?;
    let root = tree.root_node();
    let complete = complete::complete(root, source);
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
    let id = language.language.id;
    let file = ApiFile {
        path: path.to_string(),
        language: id.to_string(),
        signatures,
        reexports: Vec::new(),
        reexported: reexported::reexported(path, id, root, source),
    };
    Some(Read {
        path: path.to_string(),
        file: Some(file),
        complete,
    })
}

/// The language of `path` and how it writes signatures; none for a language without them.
fn signatures_of(path: &Path) -> Option<(&'static Compiled, &'static Signatures)> {
    let language = languages::for_path(path)?;
    Some((language, table(language.language.id)?))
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
