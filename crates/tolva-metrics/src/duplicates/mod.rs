//! Duplicate detection: blocks of equal tokens in two or more places of one language.

mod groups;
mod matches;
pub mod report;
mod tokens;
mod winnow;

pub use report::{
    CloneGroup, DUPLICATES_SCHEMA_VERSION, DuplicatesReport, DuplicationTotals, FileDuplication,
    Location,
};
pub use tokens::Abstraction;

use crate::collect::label;
use crate::languages;
use crate::lines::line_count;
use rayon::prelude::*;
use std::path::{Path, PathBuf};
use tokens::Token;

/// The smallest block reported: jscpd's defaults, which `duplicates/block` uses.
#[derive(Clone, Copy, Debug)]
pub struct Options {
    pub min_tokens: usize,
    pub min_lines: usize,
    pub abstraction: Abstraction,
}

impl Default for Options {
    fn default() -> Self {
        Self {
            min_tokens: 50,
            min_lines: 5,
            abstraction: Abstraction::default(),
        }
    }
}

/// Clone groups across `files`, tokenized in parallel; unsupported or unreadable files are left out.
pub fn duplicates(root: &Path, files: &[PathBuf], options: &Options) -> DuplicatesReport {
    let mut sources: Vec<Source> = files
        .par_iter()
        .filter_map(|path| read(root, path, options.abstraction))
        .collect();
    sources.sort_by(|a, b| a.path.cmp(&b.path));
    let groups = groups::groups(&sources, options);
    let files = groups::files(&sources, &groups);
    DuplicatesReport {
        schema: DUPLICATES_SCHEMA_VERSION,
        min_tokens: options.min_tokens,
        min_lines: options.min_lines,
        totals: DuplicationTotals::of(&files, &groups),
        groups,
        files,
    }
}

/// One tokenized file.
struct Source {
    path: String,
    language: &'static str,
    text: String,
    lines: usize,
    tokens: Vec<Token>,
    hashes: Vec<u64>,
}

fn read(root: &Path, path: &Path, abstraction: Abstraction) -> Option<Source> {
    let bytes = std::fs::read(path)
        .inspect_err(|error| eprintln!("tolva-metrics: skipping {}: {error}", path.display()))
        .ok()?;
    source(label(root, path), &bytes, abstraction)
}

fn source(path: String, bytes: &[u8], abstraction: Abstraction) -> Option<Source> {
    let language = languages::for_path(Path::new(&path))?;
    let text = String::from_utf8_lossy(bytes).into_owned();
    let mut parser = tree_sitter::Parser::new();
    parser.set_language(&language.grammar()).ok()?;
    let tree = parser.parse(text.as_bytes(), None)?;
    let tokens = tokens::tokens(tree.root_node(), text.as_bytes(), language, abstraction);
    Some(Source {
        path,
        language: language.language.id,
        lines: line_count(text.as_bytes()),
        hashes: tokens.iter().map(|token| token.hash).collect(),
        tokens,
        text,
    })
}
