//! tolva-metrics: size and complexity metrics of source files, duplicated blocks across them, the
//! import graph between them, measured with tree-sitter, and hotspots from git history.
//!
//! Each language is one table of node kinds ([`language::Language`]); the metrics themselves are
//! language-neutral.

pub mod api;
mod assertions;
mod collect;
mod complexity;
mod docs;
pub mod duplicates;
mod functions;
pub mod graph;
mod halstead;
pub mod history;
pub mod language;
pub mod languages;
mod lines;
pub mod report;
mod smells;
mod tree;

pub use collect::{changed, discover, label};
pub use report::{
    FileMetrics, FunctionMetrics, Halstead, Report, SCHEMA_VERSION, Smell, TestCase, Totals,
};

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
    parser.set_language(&language.grammar()).ok()?;
    let tree = parser.parse(source, None)?;
    let root = tree.root_node();
    let map = LineMap::of(root, source, language);
    let mut functions = functions::functions(root, source, language, &map);
    functions.sort_by(|a, b| (a.start, a.end, &a.name).cmp(&(b.start, b.end, &b.name)));
    let (code, comment) = (map.code_lines(), map.comment_lines());
    let found = smells::find(root, source, language);
    Some(FileMetrics {
        path: path.to_string(),
        language: language.language.id.to_string(),
        lines: map.lines(),
        code,
        comment,
        blank: map.lines() - code - comment,
        comment_density: density(comment, code),
        functions,
        assertions: assertions::count(root, source, language.language.id),
        smells: found.smells,
        tests: found.tests,
    })
}

/// Comment lines over comment and code lines, in percent; 0 for a file without either.
fn density(comment: usize, code: usize) -> f64 {
    #[allow(clippy::cast_precision_loss)]
    let ratio = |part: usize, whole: usize| part as f64 / whole as f64;
    match comment + code {
        0 => 0.0,
        whole => report::round(100.0 * ratio(comment, whole)),
    }
}
