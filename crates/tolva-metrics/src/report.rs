//! The JSON report: the stable output schema of `tolva-metrics`.

use serde::{Deserialize, Serialize};

/// The version of the output schema; bumped on any incompatible change.
pub const SCHEMA_VERSION: u32 = 1;

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Report {
    pub schema: u32,
    pub files: Vec<FileMetrics>,
    pub totals: Totals,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct FileMetrics {
    /// Relative to the root, with `/` separators.
    pub path: String,
    pub language: String,
    pub lines: usize,
    pub code: usize,
    /// Lines holding only comments.
    pub comment: usize,
    pub blank: usize,
    /// Ordered by start line, then end line, then name.
    pub functions: Vec<FunctionMetrics>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct FunctionMetrics {
    pub name: String,
    /// First line, one-based.
    pub start: usize,
    /// Last line, one-based and inclusive.
    pub end: usize,
    /// `end - start + 1`.
    pub length: usize,
    /// Lines of code of the function itself, without comments, blank lines, and nested functions.
    pub nloc: usize,
    pub params: usize,
    pub cyclomatic: u32,
    pub cognitive: u32,
}

#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Totals {
    pub files: usize,
    pub lines: usize,
    pub code: usize,
    pub comment: usize,
    pub blank: usize,
    pub functions: usize,
}

impl Report {
    /// A report over `files` in a deterministic order: by path.
    pub fn of(mut files: Vec<FileMetrics>) -> Self {
        files.sort_by(|a, b| a.path.cmp(&b.path));
        let totals = files.iter().fold(Totals::default(), Totals::add);
        Self {
            schema: SCHEMA_VERSION,
            files,
            totals,
        }
    }
}

impl Totals {
    fn add(self, file: &FileMetrics) -> Self {
        Self {
            files: self.files + 1,
            lines: self.lines + file.lines,
            code: self.code + file.code,
            comment: self.comment + file.comment,
            blank: self.blank + file.blank,
            functions: self.functions + file.functions.len(),
        }
    }
}
