//! Hotspots: files both complex at the head and often changed in the window.

use super::report::{FileHistory, Hotspot};
use super::workers::thread_local;
use crate::report::round;
use anyhow::Result;
use gix::hash::ObjectId;
use rayon::prelude::*;
use std::collections::BTreeMap;
use std::path::Path;

/// Changed files the engine measures with any complexity, ranked by score, then by path; the
/// files are parsed in parallel.
pub fn hotspots(
    repo: &gix::Repository,
    files: &[FileHistory],
    head: &BTreeMap<String, ObjectId>,
) -> Result<Vec<Hotspot>> {
    let shared = repo.clone().into_sync();
    let measured = files
        .par_iter()
        .filter(|file| crate::languages::for_path(Path::new(&file.path)).is_some())
        .map_init(
            || thread_local(&shared),
            |repo, file| Ok((file, complexity(repo, &file.path, head[&file.path])?)),
        )
        .collect::<Result<Vec<_>>>()?;
    let measured: Vec<_> = measured.into_iter().filter(|(_, c)| *c > 0).collect();
    let max_complexity = measured.iter().map(|(_, c)| *c).max().unwrap_or(1);
    let max_commits = measured.iter().map(|(f, _)| f.commits).max().unwrap_or(1);
    let mut scored: Vec<(f64, &FileHistory, u32)> = measured
        .into_iter()
        .map(|(file, c)| (score(c, max_complexity, file.commits, max_commits), file, c))
        .collect();
    scored.sort_by(|a, b| b.0.total_cmp(&a.0).then_with(|| a.1.path.cmp(&b.1.path)));
    Ok(scored
        .into_iter()
        .enumerate()
        .map(|(index, (score, file, complexity))| Hotspot {
            rank: index + 1,
            path: file.path.clone(),
            complexity,
            commits: file.commits,
            score: round(score),
        })
        .collect())
}

/// Cyclomatic complexity summed over the functions of the file's blob at the head.
fn complexity(repo: &gix::Repository, path: &str, blob: ObjectId) -> Result<u32> {
    let data = repo.find_blob(blob)?.take_data();
    Ok(crate::analyze_source(path, &data)
        .map_or(0, |file| file.functions.iter().map(|f| f.cyclomatic).sum()))
}

#[allow(clippy::cast_precision_loss)]
fn score(complexity: u32, max_complexity: u32, commits: usize, max_commits: usize) -> f64 {
    100.0 * f64::from(complexity) / f64::from(max_complexity) * commits as f64 / max_commits as f64
}
