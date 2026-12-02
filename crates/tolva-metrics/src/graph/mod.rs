//! The import graph: which files of the repository import which, what they import from outside,
//! the coupling of each file and directory, dependency cycles, and exported API surface.

mod cycles;
mod extract;
mod metrics;
mod report;
mod resolve;
mod resolved;
mod syntax;

pub use report::{
    Cycle, DirectoryMetrics, ExternalPackage, GRAPH_SCHEMA_VERSION, GraphReport, GraphTotals,
    ModuleMetrics,
};

use extract::Parsed;
use rayon::prelude::*;
use resolve::{Target, Workspace};
use resolved::Resolved;
use std::path::{Path, PathBuf};

/// The import graph of `files`, labeled relative to `root`, whose manifests resolution reads.
pub fn graph(root: &Path, files: &[PathBuf]) -> GraphReport {
    let parsed: Vec<Parsed> = files
        .par_iter()
        .filter_map(|path| extract::parse(root, path))
        .collect();
    let workspace = Workspace::of(root, &parsed);
    GraphReport::of(
        parsed
            .par_iter()
            .map(|file| resolve_file(&workspace, file))
            .collect(),
    )
}

fn resolve_file(workspace: &Workspace, file: &Parsed) -> Resolved {
    let resolved: Vec<Vec<Target>> = file
        .imports
        .iter()
        .map(|raw| workspace.resolve(file, raw))
        .collect();
    let targets = || resolved.iter().flatten();
    Resolved {
        path: file.path.clone(),
        language: file.language.language.id,
        imports: targets()
            .filter_map(|target| match target {
                Target::File(path) if *path != file.path => Some(path.clone()),
                _ => None,
            })
            .collect(),
        external: targets()
            .filter_map(|target| match target {
                Target::External(name) => Some(name.clone()),
                Target::File(_) => None,
            })
            .collect(),
        unresolved: resolved.iter().filter(|each| each.is_empty()).count(),
        exported: file.exported.clone(),
    }
}
