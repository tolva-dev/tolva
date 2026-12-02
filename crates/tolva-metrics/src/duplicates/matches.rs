//! Maximal runs of equal tokens shared by two places of one language, found from the fingerprints
//! they share and extended in both directions.

use super::winnow::{fingerprints, sizes};
use rayon::prelude::*;
use std::collections::HashMap;

/// A token position: the file's index among those compared, and the token's index in it.
pub type Place = (usize, usize);

/// `len` equal tokens at `first` and at `second`, where `first` comes first.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub struct Match {
    pub first: Place,
    pub second: Place,
    pub len: usize,
}

/// Every maximal shared run of at least `min_tokens` tokens. Each place a fingerprint occurs is
/// paired with the first earlier occurrence that shares such a run with it, files in the given
/// order, as jscpd pairs every copy with the first one it saw. Overlapping runs within one file
/// are cut where the second begins.
pub fn matches(files: &[&[u64]], min_tokens: usize) -> Vec<Match> {
    let (k, w) = sizes(min_tokens);
    let kept: Vec<Vec<(u64, usize)>> = files.par_iter().map(|t| fingerprints(t, k, w)).collect();
    let mut index: HashMap<u64, Vec<Place>> = HashMap::new();
    for (file, prints) in kept.iter().enumerate() {
        for (hash, at) in prints {
            index.entry(*hash).or_default().push((file, *at));
        }
    }
    let buckets: Vec<&Vec<Place>> = index.values().filter(|places| places.len() > 1).collect();
    let mut found: Vec<Match> = buckets
        .par_iter()
        .flat_map_iter(|places| pairs(files, places, k, min_tokens))
        .collect();
    found.par_sort_unstable();
    found.dedup();
    found
}

/// Each place of a bucket with the first earlier place it shares a long enough run with; only the
/// first [`TRIES`] earlier places are tried, which bounds the work on idioms repeated everywhere.
fn pairs<'a>(
    files: &'a [&[u64]],
    places: &'a [Place],
    k: usize,
    min_tokens: usize,
) -> impl Iterator<Item = Match> + 'a {
    let gram = move |(file, at): Place| &files[file][at..at + k];
    places
        .iter()
        .enumerate()
        .skip(1)
        .filter_map(move |(index, second)| {
            places[..index]
                .iter()
                .take(TRIES)
                .filter(|first| gram(**first) == gram(*second))
                .map(|first| extend(files, *first, *second, k))
                .find(|found| found.len >= min_tokens)
        })
}

const TRIES: usize = 16;

/// The run of equal tokens through the `k` at `first` and `second`, as far as it reaches.
fn extend(files: &[&[u64]], first: Place, second: Place, k: usize) -> Match {
    let (a, b) = (files[first.0], files[second.0]);
    let back = (1..=first.1.min(second.1))
        .take_while(|step| a[first.1 - step] == b[second.1 - step])
        .count();
    let room = (a.len() - first.1).min(b.len() - second.1);
    let ahead = (k..room)
        .take_while(|step| a[first.1 + step] == b[second.1 + step])
        .count();
    let (start, other) = (first.1 - back, second.1 - back);
    let len = back + k + ahead;
    let len = if first.0 == second.0 {
        len.min(other - start)
    } else {
        len
    };
    Match {
        first: (first.0, start),
        second: (second.0, other),
        len,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_the_whole_shared_run_across_files() {
        let shared: Vec<u64> = (100..160).collect();
        let a: Vec<u64> = (0..10).chain(shared.clone()).chain(20..30).collect();
        let b: Vec<u64> = (40..43).chain(shared).collect();
        let found = matches(&[&a, &b], 30);
        assert_eq!(
            found,
            vec![Match {
                first: (0, 10),
                second: (1, 3),
                len: 60
            }]
        );
    }

    #[test]
    fn pairs_every_copy_with_the_first() {
        let shared: Vec<u64> = (100..140).collect();
        let found = matches(&[&shared, &shared, &shared], 30);
        let seconds: Vec<Place> = found.iter().map(|m| m.second).collect();
        assert_eq!(seconds, vec![(1, 0), (2, 0)]);
        assert!(found.iter().all(|m| m.first == (0, 0) && m.len == 40));
    }

    #[test]
    fn cuts_overlapping_runs_in_one_file() {
        let repeated: Vec<u64> = [1, 2, 3].repeat(30);
        let found = matches(&[&repeated], 20);
        assert!(found.iter().all(|m| m.first.1 + m.len <= m.second.1));
    }

    #[test]
    fn ignores_runs_shorter_than_the_minimum() {
        let a: Vec<u64> = (0..50).collect();
        let b: Vec<u64> = (0..20).chain(1000..1030).collect();
        assert_eq!(matches(&[&a, &b], 25), vec![]);
    }
}
