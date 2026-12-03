//! The JSON report: the stable output schema of `tolva-metrics`.

pub use crate::smells::report::{Smell, TestCase};
use serde::{Deserialize, Serialize};

/// The version of the output schema; bumped on any incompatible change.
pub const SCHEMA_VERSION: u32 = 2;

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Report {
    pub schema: u32,
    pub files: Vec<FileMetrics>,
    pub totals: Totals,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileMetrics {
    /// Relative to the root, with `/` separators.
    pub path: String,
    pub language: String,
    pub lines: usize,
    pub code: usize,
    /// Lines holding only comments.
    pub comment: usize,
    pub blank: usize,
    /// Comment lines over comment and code lines, in percent.
    pub comment_density: f64,
    /// Ordered by start line, then end line, then name.
    pub functions: Vec<FunctionMetrics>,
    /// Assertions of test frameworks (`expect`, `assert`, `assert_eq!`); left out when none.
    #[serde(default, skip_serializing_if = "is_zero")]
    pub assertions: usize,
    /// Code smells and security-sensitive patterns outside test cases; left out when none.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub smells: Vec<Smell>,
    /// Test cases of test frameworks; left out when none.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub tests: Vec<TestCase>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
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
    /// The deepest nesting of conditionals, loops, and `switch`es; 0 without any.
    pub nesting: u32,
    pub halstead: Halstead,
    /// The maintainability index, 0 to 100 (higher is easier to maintain).
    pub maintainability: f64,
    /// Part of the file's public interface, as its language marks it.
    pub exported: bool,
    /// Preceded by a doc comment, or opened by a docstring.
    pub documented: bool,
}

/// Halstead's measures from the operator and operand tokens of one function.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Halstead {
    /// n1.
    pub distinct_operators: usize,
    /// n2.
    pub distinct_operands: usize,
    /// N1.
    pub operators: usize,
    /// N2.
    pub operands: usize,
    /// n1 + n2.
    pub vocabulary: usize,
    /// N1 + N2.
    pub length: usize,
    /// N × log2(n).
    pub volume: f64,
    /// n1 / 2 × N2 / n2.
    pub difficulty: f64,
    /// Difficulty × volume.
    pub effort: f64,
}

#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Totals {
    pub files: usize,
    pub lines: usize,
    pub code: usize,
    pub comment: usize,
    pub blank: usize,
    pub functions: usize,
    /// Exported functions.
    pub exported: usize,
    /// Exported functions with documentation.
    pub documented: usize,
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
            exported: self.exported + count(file, |fn_| fn_.exported),
            documented: self.documented + count(file, |fn_| fn_.exported && fn_.documented),
        }
    }
}

/// Rounded to two decimals, so reports compare as text.
pub fn round(value: f64) -> f64 {
    (value * 100.0).round() / 100.0
}

#[allow(clippy::trivially_copy_pass_by_ref)]
fn is_zero(value: &usize) -> bool {
    *value == 0
}

fn count(file: &FileMetrics, predicate: impl Fn(&FunctionMetrics) -> bool) -> usize {
    file.functions.iter().filter(|each| predicate(each)).count()
}
