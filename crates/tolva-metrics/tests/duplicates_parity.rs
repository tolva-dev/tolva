//! Parity with jscpd 5.4.3, which the duplicates module runs today: at the module's defaults (50
//! tokens, 5 lines), the fixtures repeat the same blocks at the same lines as jscpd's recorded
//! clones (`scripts/record-jscpd.sh`), except for the deliberate differences below.

use serde::Deserialize;
use std::collections::BTreeSet;
use std::path::Path;
use tolva_metrics::duplicates::{Options, duplicates};

/// (first path, why tolva-metrics differs from jscpd there).
const DIFFERENCES: &[(&str, &str)] = &[
    (
        "python/export.py",
        "a docstring is a comment, so the block reaches back over it to the `):` before",
    ),
    (
        "ruby/greeter.rb",
        "the code of a string's interpolations is tokens of its own (54 tokens; jscpd counts 44)",
    ),
];

#[derive(Deserialize)]
struct Side {
    name: String,
    start: usize,
    end: usize,
}

#[derive(Deserialize)]
struct Clone {
    first: Side,
    second: Side,
}

/// A clone by its first and second location.
type Key = (String, usize, usize, String, usize, usize);

#[test]
fn repeats_the_blocks_jscpd_finds_except_for_the_documented_differences() {
    let theirs = jscpd();
    let ours = ours();
    let mismatches: Vec<String> = theirs
        .symmetric_difference(&ours)
        .filter(|key| !DIFFERENCES.iter().any(|(path, _)| *path == key.0))
        .map(|key| {
            format!(
                "{key:?} only in {}",
                if ours.contains(key) {
                    "tolva-metrics"
                } else {
                    "jscpd"
                }
            )
        })
        .collect();
    assert!(mismatches.is_empty(), "{}", mismatches.join("\n"));
}

#[test]
fn every_documented_difference_is_still_one() {
    let (theirs, ours) = (jscpd(), ours());
    let differs = |path: &str| {
        let pick = |set: &BTreeSet<Key>| {
            set.iter()
                .filter(|key| key.0 == path)
                .cloned()
                .collect::<Vec<_>>()
        };
        pick(&theirs) != pick(&ours)
    };
    let stale: Vec<_> = DIFFERENCES
        .iter()
        .filter(|(path, _)| !differs(path))
        .collect();
    assert!(stale.is_empty(), "no longer different: {stale:?}");
}

fn jscpd() -> BTreeSet<Key> {
    let text = std::fs::read_to_string(fixtures().join("jscpd.json")).expect("recorded jscpd.json");
    let clones: Vec<Clone> = serde_json::from_str(&text).expect("valid jscpd.json");
    clones
        .into_iter()
        .map(|c| {
            (
                c.first.name,
                c.first.start,
                c.first.end,
                c.second.name,
                c.second.start,
                c.second.end,
            )
        })
        .collect()
}

fn ours() -> BTreeSet<Key> {
    let root = fixtures();
    let report = duplicates(
        &root,
        &tolva_metrics::discover(&root, &[]),
        &Options::default(),
    );
    report
        .groups
        .iter()
        .flat_map(|group| {
            let first = &group.locations[0];
            group.locations[1..].iter().map(move |copy| {
                (
                    first.path.clone(),
                    first.start,
                    first.end,
                    copy.path.clone(),
                    copy.start,
                    copy.end,
                )
            })
        })
        .collect()
}

fn fixtures() -> std::path::PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/clones")
}
