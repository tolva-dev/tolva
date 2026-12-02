//! A file with its imports resolved: the input of the metrics.

use std::collections::BTreeSet;

pub struct Resolved {
    pub path: String,
    pub language: &'static str,
    /// Files of the repository it imports, itself left out.
    pub imports: BTreeSet<String>,
    pub external: BTreeSet<String>,
    pub unresolved: usize,
    pub exported: Vec<String>,
}
