//! The JSON report of `tolva-metrics graph`.

use serde::{Deserialize, Serialize};

/// The version of the graph output schema; bumped on any incompatible change.
pub const GRAPH_SCHEMA_VERSION: u32 = 1;

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GraphReport {
    pub schema: u32,
    /// By path.
    pub files: Vec<ModuleMetrics>,
    /// By path.
    pub directories: Vec<DirectoryMetrics>,
    /// Through every import, by their members.
    pub cycles: Vec<Cycle>,
    /// Through runtime imports alone, without those needed only for type checking, by their
    /// members.
    pub runtime_cycles: Vec<Cycle>,
    /// By name.
    pub external: Vec<ExternalPackage>,
    /// By path, then line.
    pub classes: Vec<ClassMetrics>,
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
    /// Those of them it imports only for type checking (`import type`, `if TYPE_CHECKING:`): no
    /// edge at run time.
    pub type_only: Vec<String>,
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

/// One class with its CK metrics (Chidamber and Kemerer).
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct ClassMetrics {
    pub path: String,
    pub name: String,
    /// One-based line of its declaration.
    pub line: usize,
    /// The simple name of its first superclass, as written.
    pub superclass: Option<String>,
    /// Methods in its body, constructors included.
    pub methods: usize,
    /// Weighted methods per class: the cyclomatic complexity summed over its methods.
    pub wmc: u32,
    /// Depth of inheritance: superclasses above it, one for a superclass from outside the
    /// repository; 0 without one.
    pub dit: usize,
    /// Number of children: classes of the repository whose superclass it is.
    pub noc: usize,
    /// Groups its methods fall into, linked where they use one member (a field or a method);
    /// 1 is cohesive, 0 without methods.
    pub lcom4: usize,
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
    /// Those of them through imports needed only for type checking.
    pub type_only_edges: usize,
    /// Distinct external packages.
    pub external: usize,
    pub unresolved: usize,
    pub cycles: usize,
    /// Cycles through runtime imports alone.
    pub runtime_cycles: usize,
    /// Files in some cycle.
    pub files_in_cycles: usize,
    pub max_fan_out: usize,
    pub exported: usize,
    pub classes: usize,
}
