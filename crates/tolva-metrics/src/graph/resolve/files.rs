//! The files of the graph, which an import may resolve to.

use std::collections::HashSet;

pub struct Files(HashSet<String>);

impl Files {
    pub fn of(paths: impl IntoIterator<Item = String>) -> Self {
        Self(paths.into_iter().collect())
    }

    /// The first candidate that is a file of the graph.
    pub fn first(&self, candidates: impl IntoIterator<Item = String>) -> Option<String> {
        candidates
            .into_iter()
            .find(|candidate| self.0.contains(candidate))
    }
}
