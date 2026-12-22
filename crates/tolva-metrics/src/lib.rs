//! tolva-metrics: size and complexity metrics of source files, duplicated blocks across them, the
//! import graph between them, measured with tree-sitter, and hotspots from git history.
//!
//! Each language is one table of node kinds ([`language::Language`]); the metrics themselves are
//! language-neutral.

pub mod api;
mod assertions;
pub mod behavior;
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
#[doc(hidden)]
pub mod phases;
pub mod report;
mod smells;
pub mod timings;
mod tree;

pub use collect::{changed, discover, label};
pub use report::{
    FileMetrics, FunctionMetrics, Halstead, Report, SCHEMA_VERSION, Smell, TestCase, Totals,
};

use languages::Compiled;
use lines::LineMap;
use rayon::prelude::*;
use std::path::{Path, PathBuf};
use timings::{Phase, time};
use tree_sitter::Node;

/// Measures every file in parallel; unsupported or unreadable files are left out.
pub fn analyze(root: &Path, files: &[PathBuf]) -> Report {
    let measured = files
        .par_iter()
        .filter_map(|path| analyze_file(root, path))
        .collect();
    time(Phase::Report, || Report::of(measured))
}

/// Measures one file, labeled relative to `root`.
pub fn analyze_file(root: &Path, path: &Path) -> Option<FileMetrics> {
    let source = read_source(path)?;
    analyze_source(&label(root, path), &source)
}

/// Measures `source` as the language its `path` extension names.
pub fn analyze_source(path: &str, source: &[u8]) -> Option<FileMetrics> {
    let language = languages::for_path(Path::new(path))?;
    let tree = language.parse(source)?;
    let root = tree.root_node();
    let map = time(Phase::Lines, || LineMap::of(root, source, language));
    // One walk of the tree for every pass that reads all of it.
    let nodes = tree::all(root);
    let functions = sorted_functions(root, nodes.iter().copied(), source, language, &map);
    let (code, comment) = (map.code_lines(), map.comment_lines());
    let found = time(Phase::Smells, || {
        smells::find(root, &nodes, source, language)
    });
    let assertions = time(Phase::Assertions, || {
        assertions::count(nodes.iter().copied(), source, language.language.id)
    });
    Some(FileMetrics {
        path: path.to_string(),
        language: language.language.id.to_string(),
        lines: map.lines(),
        code,
        comment,
        blank: map.lines() - code - comment,
        comment_density: density(comment, code),
        functions,
        assertions,
        smells: found.smells,
        tests: found.tests,
    })
}

/// The file's bytes; an unreadable file is reported on stderr and left out.
pub(crate) fn read_source(path: &Path) -> Option<Vec<u8>> {
    time(Phase::Read, || std::fs::read(path))
        .inspect_err(|error| eprintln!("tolva-metrics: skipping {}: {error}", path.display()))
        .ok()
}

/// Every function of the tree, ordered by start line, then end line, then name.
pub(crate) fn sorted_functions<'t>(
    root: Node<'t>,
    nodes: impl Iterator<Item = Node<'t>>,
    source: &[u8],
    language: &Compiled,
    map: &LineMap,
) -> Vec<FunctionMetrics> {
    time(Phase::Functions, || {
        let mut functions = functions::functions(root, nodes, source, language, map);
        functions.sort_by(|a, b| (a.start, a.end, &a.name).cmp(&(b.start, b.end, &b.name)));
        functions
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
