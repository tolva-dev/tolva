//! A file with its imports resolved: the input of the metrics.

use super::classes::Declared;
use crate::language::Resolver;
use std::collections::BTreeSet;

pub struct Resolved {
    pub path: String,
    pub language: &'static str,
    pub family: Resolver,
    /// Files of the repository it imports, itself left out.
    pub imports: BTreeSet<String>,
    /// Those it imports only for type checking: no edge at run time.
    pub type_only: BTreeSet<String>,
    pub external: BTreeSet<String>,
    pub unresolved: usize,
    pub exported: Vec<String>,
    pub classes: Vec<Declared>,
}
