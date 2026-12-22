//! From matches to clone groups, and how many lines of each file they cover.

use super::matches::{Match, Place, matches};
use super::report::{CloneGroup, FileDuplication, Location};
use super::source::{Options, Source};
use rayon::prelude::*;
use std::collections::{BTreeMap, HashMap};

/// The clone groups of every language, each compared on its own, in a deterministic order.
pub fn groups(sources: &[Source], options: &Options) -> Vec<CloneGroup> {
    let mut languages: Vec<&str> = sources.iter().map(|source| source.language).collect();
    languages.sort_unstable();
    languages.dedup();
    let mut groups: Vec<CloneGroup> = languages
        .par_iter()
        .flat_map_iter(|language| language_groups(sources, language, options))
        .collect();
    groups.sort_by(|a, b| (&a.locations, a.tokens).cmp(&(&b.locations, b.tokens)));
    groups
}

/// Each file with the lines that any location of `groups` covers.
pub fn files(sources: &[Source], groups: &[CloneGroup]) -> Vec<FileDuplication> {
    let mut covered: HashMap<&str, Vec<bool>> = HashMap::new();
    groups
        .iter()
        .flat_map(|group| &group.locations)
        .for_each(|location| {
            let rows = covered.entry(location.path.as_str()).or_default();
            rows.resize(rows.len().max(location.end), false);
            rows[location.start - 1..location.end].fill(true);
        });
    sources
        .iter()
        .map(|source| FileDuplication {
            path: source.path.clone(),
            language: source.language.to_string(),
            lines: source.lines,
            tokens: source.tokens.len(),
            duplicated: covered
                .get(source.path.as_str())
                .map_or(0, |rows| count(rows)),
        })
        .collect()
}

/// Matches of one language with at least `min_lines` lines at their first place, grouped by
/// that place and length.
fn language_groups(sources: &[Source], language: &str, options: &Options) -> Vec<CloneGroup> {
    let members: Vec<&Source> = sources.iter().filter(|s| s.language == language).collect();
    let hashes: Vec<&[u64]> = members
        .iter()
        .map(|source| source.hashes.as_slice())
        .collect();
    let mut copies: BTreeMap<(Place, usize), Vec<Place>> = BTreeMap::new();
    matches(&hashes, options.min_tokens)
        .into_iter()
        .filter(|found| lines(&location(&members, found.first, found.len)) >= options.min_lines)
        .for_each(|Match { first, second, len }| {
            copies.entry((first, len)).or_default().push(second);
        });
    copies
        .into_iter()
        .map(|((first, len), seconds)| group(&members, language, first, len, &seconds))
        .collect()
}

fn group(
    members: &[&Source],
    language: &str,
    first: Place,
    len: usize,
    seconds: &[Place],
) -> CloneGroup {
    let head = location(members, first, len);
    let copies = seconds.iter().map(|second| location(members, *second, len));
    CloneGroup {
        language: language.to_string(),
        tokens: len,
        lines: lines(&head),
        fragment: fragment(&members[first.0].text, &head),
        locations: std::iter::once(head).chain(copies).collect(),
    }
}

fn location(members: &[&Source], (file, start): Place, len: usize) -> Location {
    let source = members[file];
    Location {
        path: source.path.clone(),
        start: source.tokens[start].first + 1,
        end: source.tokens[start + len - 1].last + 1,
    }
}

fn lines(location: &Location) -> usize {
    location.end - location.start + 1
}

/// The lines of `location` in `text`, joined by `\n`, as jscpd's report shows a clone.
fn fragment(text: &str, location: &Location) -> String {
    let rows: Vec<&str> = text
        .lines()
        .skip(location.start - 1)
        .take(lines(location))
        .collect();
    rows.join("\n")
}

fn count(rows: &[bool]) -> usize {
    rows.iter().filter(|row| **row).count()
}
