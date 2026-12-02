//! Change coupling: pairs of files the same commits change, how often, and how strongly.

use super::files::{Changeset, percent};
use super::report::{Coupling, FileHistory};
use std::collections::{BTreeMap, HashMap};

/// How many commits a reported pair shares, and the most files a counted commit changes.
pub struct Thresholds {
    pub min_coupling: usize,
    pub max_changeset: usize,
}

/// Pairs changed together at least `min_coupling` times by commits that change no more than
/// `max_changeset` files, most often first, then by paths.
pub fn couplings(
    changesets: &[Changeset<'_>],
    files: &[FileHistory],
    options: &Thresholds,
    commits: usize,
) -> Vec<Coupling> {
    let changed: HashMap<&str, usize> =
        files.iter().map(|f| (f.path.as_str(), f.commits)).collect();
    let mut found: Vec<Coupling> = pairs(changesets, options.max_changeset)
        .into_iter()
        .filter(|(_, together)| *together >= options.min_coupling.max(1))
        .map(|((a, b), together)| {
            let fewer = changed[a].min(changed[b]);
            Coupling {
                paths: [a.to_string(), b.to_string()],
                commits: together,
                support: percent(together, commits),
                confidence: percent(together, fewer),
            }
        })
        .collect();
    found.sort_by(|x, y| {
        y.commits
            .cmp(&x.commits)
            .then_with(|| x.paths.cmp(&y.paths))
    });
    found
}

/// How many commits changed each pair of paths, the pair in path order.
fn pairs<'a>(changesets: &'a [Changeset<'_>], max: usize) -> BTreeMap<(&'a str, &'a str), usize> {
    changesets
        .iter()
        .filter(|set| (2..=max).contains(&set.files.len()))
        .flat_map(|set| {
            let mut paths: Vec<&str> = set.files.iter().map(|f| f.path.as_str()).collect();
            paths.sort_unstable();
            let pairs: Vec<(&str, &str)> = paths
                .iter()
                .enumerate()
                .flat_map(|(i, a)| paths[i + 1..].iter().map(move |b| (*a, *b)))
                .collect();
            pairs
        })
        .fold(BTreeMap::new(), |mut counts, pair| {
            *counts.entry(pair).or_default() += 1;
            counts
        })
}
