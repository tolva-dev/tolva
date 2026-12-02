//! The JSON report of `tolva-metrics history`, with a schema of its own.

use serde::{Deserialize, Serialize};

/// The version of the history schema; bumped on any incompatible change.
pub const HISTORY_SCHEMA_VERSION: u32 = 1;

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HistoryReport {
    pub schema: u32,
    /// The commit the window ends at.
    pub head: String,
    /// Its committer time, in seconds since the epoch: the window is anchored here, not at the clock.
    pub head_time: i64,
    /// The length of the window in days.
    pub days: u32,
    /// The oldest commit time inside the window.
    pub since: i64,
    /// Non-merge commits in the window.
    pub commits: usize,
    /// Distinct authors of those commits.
    pub authors: usize,
    /// Files at the head changed in the window, by path.
    pub files: Vec<FileHistory>,
    /// File pairs changed together at least `minCoupling` times, most often first.
    pub couplings: Vec<Coupling>,
    /// Changed files with complexity, by rank.
    pub hotspots: Vec<Hotspot>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileHistory {
    pub path: String,
    /// Commits in the window that changed the file.
    pub commits: usize,
    /// Lines added and removed over those commits; 0 for binary content.
    pub added: usize,
    pub removed: usize,
    /// Distinct authors of those commits.
    pub authors: usize,
    /// The share of those commits by its most frequent author, in percent.
    pub ownership: f64,
    /// Commit times of the first and last of those commits.
    pub first_commit: i64,
    pub last_commit: i64,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Coupling {
    /// The two paths, in order.
    pub paths: [String; 2],
    /// Commits that changed both.
    pub commits: usize,
    /// Those commits over every commit of the window, in percent.
    pub support: f64,
    /// Those commits over the commits of the less often changed file, in percent.
    pub confidence: f64,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Hotspot {
    /// One-based; ties keep the order of the path.
    pub rank: usize,
    pub path: String,
    /// Cyclomatic complexity summed over the file's functions at the head.
    pub complexity: u32,
    /// Commits in the window that changed it.
    pub commits: usize,
    /// Complexity and commits, each over the highest among hotspots, multiplied: 0 to 100.
    pub score: f64,
}
