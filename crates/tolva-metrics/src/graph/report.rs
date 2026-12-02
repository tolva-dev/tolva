//! The JSON report of `tolva-metrics graph`.

use serde::{Deserialize, Serialize};

/// The version of the graph output schema; bumped on any incompatible change.
pub const GRAPH_SCHEMA_VERSION: u32 = 1;

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct GraphReport {
    pub schema: u32,
    /// By path.
    pub files: Vec<ModuleMetrics>,
    /// By path.
    pub directories: Vec<DirectoryMetrics>,
    /// By their first member.
    pub cycles: Vec<Cycle>,
    /// By name.
    pub external: Vec<ExternalPackage>,
    pub totals: GraphTotals,
}

/// One file as a module of the graph.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ModuleMetrics {
    pub path: String,
    pub language: String,
    /// Files of the repository that import this one (afferent coupling).
    pub fan_in: usize,
    /// Files of the repository this one imports (efferent coupling).
    pub fan_out: usize,
    /// `fanOut / (fanIn + fanOut)`; 0 without either.
    pub instability: f64,
    /// The files it imports, by path.
    pub imports: Vec<String>,
    /// The external packages it imports, by name.
    pub external: Vec<String>,
    /// Imports that named nothing found: a relative path to a missing or unsupported file.
    pub unresolved: usize,
    /// Exported functions, as the documentation metrics mark them.
    pub exported_count: usize,
    /// Their names, sorted and distinct.
    pub exported: Vec<String>,
}

/// The files directly in one directory (a package), as one module.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DirectoryMetrics {
    /// Empty for the root.
    pub path: String,
    pub files: usize,
    /// Files outside it that import one of its files (Ca).
    pub afferent: usize,
    /// Its files that import a file outside it (Ce).
    pub efferent: usize,
    /// `Ce / (Ca + Ce)`; 0 without either.
    pub instability: f64,
    pub exported_count: usize,
}

/// A strongly connected set of files: each reaches every other through imports.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Cycle {
    /// A hash of the sorted members, stable while the members are.
    pub id: String,
    pub size: usize,
    /// Sorted.
    pub members: Vec<String>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct ExternalPackage {
    pub name: String,
    /// Files that import it.
    pub importers: usize,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GraphTotals {
    pub files: usize,
    /// Imports between files of the repository, each pair once.
    pub edges: usize,
    /// Distinct external packages.
    pub external: usize,
    pub unresolved: usize,
    pub cycles: usize,
    /// Files in some cycle.
    pub files_in_cycles: usize,
    pub max_fan_out: usize,
    pub exported: usize,
}
