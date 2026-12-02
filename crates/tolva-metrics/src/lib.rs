//! tolva-metrics: size and complexity metrics of source files, and duplicated blocks across them,
//! measured with tree-sitter.
//!
//! Each language is one table of node kinds ([`language::Language`]); the metrics themselves are
//! language-neutral.

mod collect;
mod complexity;
pub mod duplicates;
mod functions;
pub mod language;
pub mod languages;
mod lines;
pub mod report;
mod tree;

pub use collect::{changed, discover, label};
pub use report::{FileMetrics, FunctionMetrics, Report, SCHEMA_VERSION, Totals};

use lines::LineMap;
use rayon::prelude::*;
use std::path::{Path, PathBuf};

/// Measures every file in parallel; unsupported or unreadable files are left out.
pub fn analyze(root: &Path, files: &[PathBuf]) -> Report {
    Report::of(
        files
            .par_iter()
            .filter_map(|path| analyze_file(root, path))
            .collect(),
    )
}

/// Measures one file, labeled relative to `root`.
pub fn analyze_file(root: &Path, path: &Path) -> Option<FileMetrics> {
    let source = std::fs::read(path)
        .inspect_err(|error| eprintln!("tolva-metrics: skipping {}: {error}", path.display()))
        .ok()?;
    analyze_source(&label(root, path), &source)
}

/// Measures `source` as the language its `path` extension names.
pub fn analyze_source(path: &str, source: &[u8]) -> Option<FileMetrics> {
    let language = languages::for_path(Path::new(path))?;
    let mut parser = tree_sitter::Parser::new();
    parser.set_language(&language.grammar).ok()?;
    let tree = parser.parse(source, None)?;
    let root = tree.root_node();
    let map = LineMap::of(root, source, language);
    let mut functions = functions::functions(root, source, language, &map);
    functions.sort_by(|a, b| (a.start, a.end, &a.name).cmp(&(b.start, b.end, &b.name)));
    Some(FileMetrics {
        path: path.to_string(),
        language: language.language.id.to_string(),
        lines: map.lines(),
        code: map.code_lines(),
        comment: map.comment_lines(),
        blank: map.lines() - map.code_lines() - map.comment_lines(),
        functions,
    })
}
