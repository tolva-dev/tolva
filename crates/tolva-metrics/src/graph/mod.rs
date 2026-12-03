//! The import graph: which files of the repository import which, what they import from outside,
//! the coupling of each file and directory, dependency cycles, and exported API surface.

mod classes;
mod cycles;
mod extract;
mod marks;
mod metrics;
mod references;
mod report;
mod resolve;
mod resolved;
mod syntax;

pub use report::{
    ClassMetrics, Cycle, DirectoryMetrics, ExternalPackage, GRAPH_SCHEMA_VERSION, GraphReport,
    GraphTotals, ModuleMetrics,
};

use crate::timings::{Phase, time};
use extract::{Parsed, Raw};
use rayon::prelude::*;
use resolve::{Target, Workspace};
use resolved::Resolved;
use std::collections::BTreeSet;
use std::path::{Path, PathBuf};

/// The import graph of `files`, labeled relative to `root`, whose manifests resolution reads.
pub fn graph(root: &Path, files: &[PathBuf]) -> GraphReport {
    let parsed: Vec<Parsed> = files
        .par_iter()
        .filter_map(|path| extract::parse(root, path))
        .collect();
    let resolved = time(Phase::Resolve, || {
        let workspace = Workspace::of(root, &parsed);
        parsed
            .par_iter()
            .map(|file| resolve_file(&workspace, file))
            .collect()
    });
    time(Phase::Report, || GraphReport::of(resolved))
}

/// The imports of one parsed file, for the benchmarks.
pub(crate) fn imports_of(
    path: &str,
    language: &'static crate::languages::Compiled,
    root: tree_sitter::Node,
    source: &[u8],
) -> usize {
    extract::of_tree(path, language, root, source).imports.len()
}

/// Each file of `files` with the files of the repository it exports again to its importers: Rust's
/// `pub use` and `pub mod`, JavaScript's `export … from`, and every import of a Python
/// `__init__.py`; files without any are left out.
pub fn reexports(root: &Path, files: &[PathBuf]) -> Vec<(String, BTreeSet<String>)> {
    let parsed: Vec<Parsed> = files
        .par_iter()
        .filter_map(|path| extract::parse(root, path))
        .collect();
    let workspace = Workspace::of(root, &parsed);
    parsed
        .par_iter()
        .map(|file| (file.path.clone(), reexported(&workspace, file)))
        .filter(|(_, targets)| !targets.is_empty())
        .collect()
}

fn reexported(workspace: &Workspace, file: &Parsed) -> BTreeSet<String> {
    let init = file.path.ends_with("__init__.py");
    let raws: Vec<(&Raw, Vec<Target>)> = file
        .imports
        .iter()
        .filter(|raw| (raw.reexport || init) && !raw.reference)
        .map(|raw| (raw, workspace.resolve(file, raw)))
        .collect();
    files(&raws, &file.path, false)
}

fn resolve_file(workspace: &Workspace, file: &Parsed) -> Resolved {
    let resolved: Vec<(&Raw, Vec<Target>)> = file
        .imports
        .iter()
        .map(|raw| (raw, workspace.resolve(file, raw)))
        .collect();
    let imports = files(&resolved, &file.path, false);
    let runtime = files(&resolved, &file.path, true);
    Resolved {
        path: file.path.clone(),
        language: file.language.language.id,
        family: file.language.language.imports.resolver,
        type_only: imports.difference(&runtime).cloned().collect(),
        imports,
        external: resolved
            .iter()
            .flat_map(|(_, targets)| targets)
            .filter_map(|target| match target {
                Target::External(name) => Some(name.clone()),
                Target::File(_) => None,
            })
            .collect(),
        unresolved: resolved
            .iter()
            .filter(|(raw, targets)| !raw.reference && targets.is_empty())
            .count(),
        exported: file.exported.clone(),
        classes: file.classes.clone(),
    }
}

/// The files of the repository the imports reach, `path` itself left out; through runtime imports
/// alone when `runtime`.
fn files(resolved: &[(&Raw, Vec<Target>)], path: &str, runtime: bool) -> BTreeSet<String> {
    resolved
        .iter()
        .filter(|(raw, _)| !runtime || !raw.type_only)
        .flat_map(|(_, targets)| targets)
        .filter_map(|target| match target {
            Target::File(found) if found != path => Some(found.clone()),
            _ => None,
        })
        .collect()
}
