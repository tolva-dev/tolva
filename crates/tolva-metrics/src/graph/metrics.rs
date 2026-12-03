//! Coupling per file and per directory, and the report built from them.

use super::classes::Located;
use super::cycles::cycles;
use super::report::{
    Cycle, DirectoryMetrics, ExternalPackage, GRAPH_SCHEMA_VERSION, GraphReport, GraphTotals,
    ModuleMetrics,
};
use super::resolve::paths::parent;
use super::resolved::Resolved;
use crate::report::round;
use std::collections::{BTreeMap, BTreeSet};

impl GraphReport {
    /// The report over resolved files in a deterministic order.
    pub(crate) fn of(mut modules: Vec<Resolved>) -> Self {
        modules.sort_by(|a, b| a.path.cmp(&b.path));
        let fan_in = fan_in(&modules);
        let files: Vec<ModuleMetrics> = modules.iter().map(|each| module(each, &fan_in)).collect();
        let cycles = cycles(&modules, true);
        let runtime_cycles = super::cycles::cycles(&modules, false);
        let external = external(&modules);
        let classes = super::classes::metrics(&located(&modules));
        let totals = GraphTotals {
            classes: classes.len(),
            ..totals(&files, [&cycles, &runtime_cycles], external.len())
        };
        Self {
            schema: GRAPH_SCHEMA_VERSION,
            directories: directories(&modules),
            files,
            cycles,
            runtime_cycles,
            external,
            classes,
            totals,
        }
    }
}

fn located(modules: &[Resolved]) -> Vec<Located<'_>> {
    modules
        .iter()
        .flat_map(|each| {
            each.classes.iter().map(|class| Located {
                path: &each.path,
                family: each.family,
                class,
            })
        })
        .collect()
}

fn module(resolved: &Resolved, fan_in: &BTreeMap<&str, usize>) -> ModuleMetrics {
    let fan_in = fan_in.get(resolved.path.as_str()).copied().unwrap_or(0);
    let fan_out = resolved.imports.len();
    ModuleMetrics {
        path: resolved.path.clone(),
        language: resolved.language.to_string(),
        fan_in,
        fan_out,
        instability: instability(fan_in, fan_out),
        imports: resolved.imports.iter().cloned().collect(),
        type_only: resolved.type_only.iter().cloned().collect(),
        external: resolved.external.iter().cloned().collect(),
        unresolved: resolved.unresolved,
        exported_count: resolved.exported.len(),
        exported: resolved.exported.clone(),
    }
}

fn fan_in(modules: &[Resolved]) -> BTreeMap<&str, usize> {
    let mut counts = BTreeMap::new();
    modules
        .iter()
        .flat_map(|each| each.imports.iter())
        .for_each(|target| *counts.entry(target.as_str()).or_insert(0) += 1);
    counts
}

/// Each directory's files as one package: Ca, Ce, and instability across its border.
fn directories(modules: &[Resolved]) -> Vec<DirectoryMetrics> {
    let members: BTreeMap<&str, Vec<&Resolved>> =
        modules.iter().fold(BTreeMap::new(), |mut members, each| {
            members.entry(parent(&each.path)).or_default().push(each);
            members
        });
    members
        .iter()
        .map(|(dir, inside)| {
            let outside = |path: &String| parent(path) != *dir;
            let afferent = modules
                .iter()
                .filter(|each| outside(&each.path))
                .filter(|each| each.imports.iter().any(|target| !outside(target)))
                .count();
            let efferent = inside
                .iter()
                .filter(|each| each.imports.iter().any(outside))
                .count();
            DirectoryMetrics {
                path: (*dir).to_string(),
                files: inside.len(),
                afferent,
                efferent,
                instability: instability(afferent, efferent),
                exported_count: inside.iter().map(|each| each.exported.len()).sum(),
            }
        })
        .collect()
}

fn external(modules: &[Resolved]) -> Vec<ExternalPackage> {
    let mut importers: BTreeMap<&str, usize> = BTreeMap::new();
    modules
        .iter()
        .flat_map(|each| each.external.iter())
        .for_each(|name| *importers.entry(name.as_str()).or_insert(0) += 1);
    importers
        .into_iter()
        .map(|(name, importers)| ExternalPackage {
            name: name.to_string(),
            importers,
        })
        .collect()
}

fn totals(
    files: &[ModuleMetrics],
    [cycles, runtime]: [&[Cycle]; 2],
    external: usize,
) -> GraphTotals {
    let in_cycles: BTreeSet<&str> = cycles
        .iter()
        .flat_map(|cycle| cycle.members.iter().map(String::as_str))
        .collect();
    GraphTotals {
        files: files.len(),
        edges: files.iter().map(|file| file.fan_out).sum(),
        type_only_edges: files.iter().map(|file| file.type_only.len()).sum(),
        external,
        unresolved: files.iter().map(|file| file.unresolved).sum(),
        cycles: cycles.len(),
        runtime_cycles: runtime.len(),
        files_in_cycles: in_cycles.len(),
        max_fan_out: files.iter().map(|file| file.fan_out).max().unwrap_or(0),
        exported: files.iter().map(|file| file.exported_count).sum(),
        classes: 0,
    }
}

/// Outgoing over all coupling, two decimals; 0 without any.
fn instability(afferent: usize, efferent: usize) -> f64 {
    #[allow(clippy::cast_precision_loss)]
    match afferent + efferent {
        0 => 0.0,
        total => round(efferent as f64 / total as f64),
    }
}
