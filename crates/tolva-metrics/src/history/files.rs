//! Churn, age, and authors per file, summed over the changesets of the window.

use super::changes::FileChange;
use super::report::FileHistory;
use super::walk::Commit;
use crate::report::round;
use gix::hash::ObjectId;
use std::collections::BTreeMap;

/// One commit and the files of the head it changed.
pub struct Changeset<'a> {
    pub commit: &'a Commit,
    pub files: Vec<FileChange>,
}

/// One entry per changed file, by path.
pub fn files(changesets: &[Changeset<'_>]) -> Vec<FileHistory> {
    let tallies = changesets
        .iter()
        .flat_map(|set| set.files.iter().map(move |change| (set.commit, change)))
        .fold(
            BTreeMap::<&str, Tally>::new(),
            |mut tallies, (commit, change)| {
                tallies.entry(&change.path).or_default().add(commit, change);
                tallies
            },
        );
    tallies
        .into_iter()
        .map(|(path, tally)| tally.into_file(path))
        .collect()
}

#[derive(Default)]
struct Tally {
    commits: usize,
    added: usize,
    removed: usize,
    authors: BTreeMap<ObjectId, usize>,
    first: Option<i64>,
    last: Option<i64>,
}

impl Tally {
    fn add(&mut self, commit: &Commit, change: &FileChange) {
        self.commits += 1;
        self.added += change.added;
        self.removed += change.removed;
        *self.authors.entry(commit.author).or_default() += 1;
        self.first = Some(self.first.map_or(commit.time, |time| time.min(commit.time)));
        self.last = Some(self.last.map_or(commit.time, |time| time.max(commit.time)));
    }

    fn into_file(self, path: &str) -> FileHistory {
        let top = self.authors.values().max().copied().unwrap_or(0);
        FileHistory {
            path: path.to_string(),
            commits: self.commits,
            added: self.added,
            removed: self.removed,
            authors: self.authors.len(),
            ownership: percent(top, self.commits),
            first_commit: self.first.unwrap_or_default(),
            last_commit: self.last.unwrap_or_default(),
        }
    }
}

/// `part` over `whole` in percent, rounded to two decimals; 0 over nothing.
#[allow(clippy::cast_precision_loss)]
pub fn percent(part: usize, whole: usize) -> f64 {
    match whole {
        0 => 0.0,
        whole => round(100.0 * part as f64 / whole as f64),
    }
}
