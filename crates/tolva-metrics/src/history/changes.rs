//! What one commit changed: the blobs its tree differs in from its parent's, with line counts.

use anyhow::Result;
use gix::diff::blob::{Algorithm, Diff, InternedInput};
use gix::diff::tree::recorder::Change;
use gix::hash::ObjectId;
use gix::objs::TreeRefIter;

/// A file one commit changed and how many lines it added and removed.
pub struct FileChange {
    pub path: String,
    pub added: usize,
    pub removed: usize,
}

/// The files `commit` changed against its first parent, or all of them for a root commit.
pub fn changes(repo: &gix::Repository, commit: ObjectId) -> Result<Vec<FileChange>> {
    let commit = repo.find_commit(commit)?;
    let new = commit.tree()?;
    let old = match commit.parent_ids().next() {
        Some(parent) => repo.find_commit(parent)?.tree()?,
        None => repo.empty_tree(),
    };
    let mut recorder = gix::diff::tree::Recorder::default();
    gix::diff::tree(
        TreeRefIter::from_bytes(&old.data, old.id.kind()),
        TreeRefIter::from_bytes(&new.data, new.id.kind()),
        gix::diff::tree::State::default(),
        &repo.objects,
        &mut recorder,
    )?;
    recorder
        .records
        .iter()
        .filter_map(|change| blob_change(repo, change).transpose())
        .collect()
}

fn blob_change(repo: &gix::Repository, change: &Change) -> Result<Option<FileChange>> {
    let (before, after, path) = match change {
        Change::Addition {
            entry_mode,
            oid,
            path,
            ..
        } if entry_mode.is_blob() => (None, Some(*oid), path),
        Change::Deletion {
            entry_mode,
            oid,
            path,
            ..
        } if entry_mode.is_blob() => (Some(*oid), None, path),
        Change::Modification {
            previous_entry_mode,
            previous_oid,
            entry_mode,
            oid,
            path,
        } if entry_mode.is_blob() => (
            previous_entry_mode.is_blob().then_some(*previous_oid),
            Some(*oid),
            path,
        ),
        _ => return Ok(None),
    };
    let (added, removed) = line_counts(&data(repo, before)?, &data(repo, after)?);
    Ok(Some(FileChange {
        path: path.to_string(),
        added,
        removed,
    }))
}

fn data(repo: &gix::Repository, id: Option<ObjectId>) -> Result<Vec<u8>> {
    Ok(match id {
        Some(id) => repo.find_blob(id)?.take_data(),
        None => Vec::new(),
    })
}

/// Lines added and removed, as `git diff --numstat` counts them; 0 for binary content.
fn line_counts(before: &[u8], after: &[u8]) -> (usize, usize) {
    if is_binary(before) || is_binary(after) {
        return (0, 0);
    }
    let input = InternedInput::new(before, after);
    let diff = Diff::compute(Algorithm::Histogram, &input);
    (
        diff.count_additions() as usize,
        diff.count_removals() as usize,
    )
}

/// Git's heuristic: a NUL byte in the first 8000 bytes.
fn is_binary(data: &[u8]) -> bool {
    data.iter().take(8000).any(|byte| *byte == 0)
}
