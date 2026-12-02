//! The JSON report of `tolva-metrics duplicates`.

use serde::{Deserialize, Serialize};

/// The version of the duplicates output schema; bumped on any incompatible change.
pub const DUPLICATES_SCHEMA_VERSION: u32 = 1;

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DuplicatesReport {
    pub schema: u32,
    pub min_tokens: usize,
    pub min_lines: usize,
    /// Ordered by the path and start line of their first location.
    pub groups: Vec<CloneGroup>,
    /// Every file compared, by path.
    pub files: Vec<FileDuplication>,
    pub totals: DuplicationTotals,
}

/// One block and the places it is repeated: the first location, then each copy of it.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct CloneGroup {
    pub language: String,
    /// Tokens the copies share.
    pub tokens: usize,
    /// Lines of the first location.
    pub lines: usize,
    /// The lines of the first location, joined by `\n`.
    pub fragment: String,
    pub locations: Vec<Location>,
}

#[derive(Clone, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
pub struct Location {
    pub path: String,
    /// First line, one-based.
    pub start: usize,
    /// Last line, one-based and inclusive.
    pub end: usize,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct FileDuplication {
    pub path: String,
    pub language: String,
    pub lines: usize,
    pub tokens: usize,
    /// Lines inside any location of a clone group.
    pub duplicated: usize,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct DuplicationTotals {
    pub files: usize,
    pub lines: usize,
    pub tokens: usize,
    pub duplicated: usize,
    pub groups: usize,
    /// Pairs of a first location and one copy.
    pub clones: usize,
    /// `duplicated` over `lines`, in percent, to two decimals.
    pub percentage: f64,
}

impl DuplicationTotals {
    pub fn of(files: &[FileDuplication], groups: &[CloneGroup]) -> Self {
        let lines = files.iter().map(|file| file.lines).sum();
        let duplicated = files.iter().map(|file| file.duplicated).sum();
        Self {
            files: files.len(),
            lines,
            tokens: files.iter().map(|file| file.tokens).sum(),
            duplicated,
            groups: groups.len(),
            clones: groups.iter().map(|group| group.locations.len() - 1).sum(),
            percentage: percentage(duplicated, lines),
        }
    }
}

#[allow(clippy::cast_precision_loss)]
fn percentage(part: usize, whole: usize) -> f64 {
    if whole == 0 {
        return 0.0;
    }
    (part as f64 * 10_000.0 / whole as f64).round() / 100.0
}
