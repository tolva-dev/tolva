//! The JSON report of `tolva-metrics behavior`: the entry points and test names of every file.

use serde::{Deserialize, Serialize};

/// The version of the behavior report's schema; bumped on any incompatible change.
pub const BEHAVIOR_SCHEMA_VERSION: u32 = 1;

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct BehaviorReport {
    pub schema: u32,
    /// By path; files without an entry point or a test are left out.
    pub files: Vec<BehaviorFile>,
    /// Files of a supported language the engine could not read or parse without errors, sorted:
    /// what they declare is unknown, so they are not compared. Left out when none.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub unmeasured: Vec<String>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct BehaviorFile {
    /// Relative to the root, with `/` separators.
    pub path: String,
    pub language: String,
    /// By line, then kind and name; left out when none.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub entries: Vec<Entry>,
    /// By line; left out when none.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub tests: Vec<NamedTest>,
}

/// One way in from outside: a CLI command or flag, or an HTTP route.
#[derive(Clone, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
pub struct Entry {
    /// One-based.
    pub line: usize,
    /// `command`, `flag`, or `route`.
    pub kind: String,
    /// `deploy`, `--force`, `GET /users/:id`.
    pub name: String,
    /// The library the file declares it with, as the module it imports names it.
    pub framework: String,
}

/// One test case of a test framework, by the name the metrics report gives it.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct NamedTest {
    pub name: String,
    /// First line, one-based.
    pub line: usize,
}
