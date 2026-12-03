//! The commits of the window: non-merge ancestors of the head, by commit time, no older than
//! the head's commit time minus the window.

use anyhow::{Context, Result};
use gix::hash::ObjectId;
use gix::revision::walk::CommitTimeOrder;
use gix::revision::walk::Sorting;

const DAY: i64 = 86_400;

/// One commit of the window and who wrote it, as a hash of the author's email.
pub struct Commit {
    pub id: ObjectId,
    pub time: i64,
    pub author: ObjectId,
}

/// The head, where the window starts, and its commits, newest first.
pub struct Window {
    pub head: ObjectId,
    pub head_time: i64,
    pub since: i64,
    pub commits: Vec<Commit>,
}

/// The window of `days` before `rev`'s commit time.
pub fn window(repo: &gix::Repository, rev: &str, days: u32) -> Result<Window> {
    let head = repo
        .rev_parse_single(rev)
        .with_context(|| format!("resolving {rev}"))?
        .object()?
        .peel_to_commit()?;
    let head_time = head.time()?.seconds;
    let since = head_time - i64::from(days) * DAY;
    let mailmap = mailmap_of(&head);
    let sorting = Sorting::ByCommitTimeCutoff {
        order: CommitTimeOrder::NewestFirst,
        seconds: since,
    };
    let commits = repo
        .rev_walk([head.id])
        .sorting(sorting)
        .all()?
        .filter_map(|info| commit_of(info, &mailmap).transpose())
        .collect::<Result<Vec<_>>>()?;
    Ok(Window {
        head: head.id,
        head_time,
        since,
        commits,
    })
}

fn commit_of(
    info: gix::Result<gix::revision::walk::Info<'_>>,
    mailmap: &gix::mailmap::Snapshot,
) -> Result<Option<Commit>> {
    let info = info?;
    if info.parent_ids.len() > 1 {
        return Ok(None);
    }
    let object = info.object()?;
    let email = mailmap.resolve(object.author()?).email.to_ascii_lowercase();
    Ok(Some(Commit {
        id: info.id,
        time: info.commit_time(),
        author: gix::objs::compute_hash(info.id.kind(), gix::objs::Kind::Blob, &email)?,
    }))
}

/// The `.mailmap` of the head's tree, so a worktree edit never changes the result.
fn mailmap_of(head: &gix::Commit<'_>) -> gix::mailmap::Snapshot {
    let blob = head
        .tree()
        .ok()
        .and_then(|tree| tree.lookup_entry_by_path(".mailmap").ok().flatten())
        .and_then(|entry| entry.object().ok());
    blob.map_or_else(gix::mailmap::Snapshot::default, |blob| {
        gix::mailmap::Snapshot::from_bytes(&blob.data)
    })
}
