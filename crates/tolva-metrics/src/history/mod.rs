//! Git history: churn, age, and authors per file over a window, files changed together, and
//! hotspots (complexity × churn). Read with gitoxide; nothing of the repository runs.

mod changes;
mod coupling;
mod files;
mod hotspots;
pub mod report;
mod walk;

pub use report::{Coupling, FileHistory, HISTORY_SCHEMA_VERSION, HistoryReport, Hotspot};

use anyhow::{Context, Result};
use files::Changeset;
use gix::hash::ObjectId;
use rayon::prelude::*;
use std::collections::BTreeMap;
use std::path::Path;

/// Bytes of decoded objects each thread keeps, so deltas against recent blobs resolve once.
const OBJECT_CACHE: usize = 64 * 1024 * 1024;

/// The window and the thresholds of a history report.
#[derive(Clone, Debug)]
pub struct Options {
    /// The commit the window ends at.
    pub rev: String,
    /// Days before its commit time.
    pub days: u32,
    /// The fewest commits a reported pair shares.
    pub min_coupling: usize,
    /// Commits changing more files than this are left out of coupling (formatting, renames).
    pub max_changeset: usize,
}

impl Default for Options {
    fn default() -> Self {
        Self {
            rev: "HEAD".to_string(),
            days: 180,
            min_coupling: 3,
            max_changeset: 30,
        }
    }
}

/// The history of the repository at `root` over the window `options` describe.
///
/// # Errors
///
/// When `root` is not a repository, the revision does not resolve, or an object is unreadable.
pub fn history(root: &Path, options: &Options) -> Result<HistoryReport> {
    let repo = gix::open_opts(root, gix::open::Options::isolated())
        .with_context(|| format!("opening the repository at {}", root.display()))?;
    let window = walk::window(&repo, &options.rev, options.days)?;
    let head = head_files(&repo, window.head)?;
    let changesets = changesets(&repo, &window.commits, &head)?;
    let files = files::files(&changesets);
    let couplings = coupling::couplings(&changesets, &files, options, window.commits.len());
    Ok(HistoryReport {
        schema: HISTORY_SCHEMA_VERSION,
        head: window.head.to_string(),
        head_time: window.head_time,
        days: options.days,
        since: window.since,
        commits: window.commits.len(),
        authors: distinct_authors(&window.commits),
        hotspots: hotspots::hotspots(&repo, &files, &head)?,
        files,
        couplings,
    })
}

/// The blobs of the head's tree by path: only files that still exist are reported.
fn head_files(repo: &gix::Repository, head: ObjectId) -> Result<BTreeMap<String, ObjectId>> {
    let mut recorder = gix::traverse::tree::Recorder::default();
    repo.find_commit(head)?
        .tree()?
        .traverse()
        .breadthfirst(&mut recorder)?;
    Ok(recorder
        .records
        .into_iter()
        .filter(|entry| entry.mode.is_blob())
        .map(|entry| (entry.filepath.to_string(), entry.oid))
        .collect())
}

/// Every commit's changes to files of the head, diffed in parallel, newest commit first.
fn changesets<'a>(
    repo: &gix::Repository,
    commits: &'a [walk::Commit],
    head: &BTreeMap<String, ObjectId>,
) -> Result<Vec<Changeset<'a>>> {
    let shared = repo.clone().into_sync();
    commits
        .par_iter()
        .map_init(
            || thread_local(&shared),
            |repo, commit| {
                let mut files = changes::changes(repo, commit.id)?;
                files.retain(|change| head.contains_key(&change.path));
                Ok(Changeset { commit, files })
            },
        )
        .collect()
}

/// The repository for one worker thread, caching the objects it decodes.
fn thread_local(shared: &gix::ThreadSafeRepository) -> gix::Repository {
    let mut repo = shared.to_thread_local();
    repo.object_cache_size_if_unset(OBJECT_CACHE);
    repo
}

fn distinct_authors(commits: &[walk::Commit]) -> usize {
    let mut authors: Vec<_> = commits.iter().map(|commit| commit.author).collect();
    authors.sort_unstable();
    authors.dedup();
    authors.len()
}
