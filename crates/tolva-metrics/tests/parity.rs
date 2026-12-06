//! Parity with lizard 1.26.1, which the complexity module runs today: the cyclomatic complexity,
//! lines of code, and name of every fixture function match lizard's recorded output
//! (`scripts/record-lizard.sh`), except for the deliberate differences below. The fixtures are read
//! from a copy under real names (`copied`).

mod copied;

use copied::Copied;
use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;
use tolva_metrics::FunctionMetrics;

/// (path, start line, why tolva-metrics differs from lizard there).
const DIFFERENCES: &[(&str, usize, &str)] = &[
    (
        "go/sample.go",
        39,
        "anonymous functions are `(anonymous)` in every language, not `anonymous__0`",
    ),
    (
        "ruby/sample.rb",
        27,
        "lizard ends the method at the `end` of its `case`",
    ),
    (
        "ruby/sample.rb",
        35,
        "a method-level `rescue` belongs to the method and is a decision, like `catch`",
    ),
    (
        "tsx/sample.tsx",
        6,
        "JSX lines are lines of code; lizard leaves some out",
    ),
];

/// A function by path, start line, and name.
type Key = (String, usize, String);

#[derive(Debug, PartialEq, Eq)]
struct Measured {
    end: usize,
    nloc: usize,
    cyclomatic: u32,
}

#[test]
fn matches_lizard_except_for_the_documented_differences() {
    let lizard = lizard();
    let ours = ours();
    let keys: BTreeSet<_> = lizard.keys().chain(ours.keys()).collect();
    let mismatches: Vec<_> = keys
        .into_iter()
        .filter(|key| !is_documented(key))
        .filter(|key| lizard.get(*key) != ours.get(*key))
        .map(|key| {
            format!(
                "{key:?}: lizard {:?}, tolva-metrics {:?}",
                lizard.get(key),
                ours.get(key)
            )
        })
        .collect();
    assert!(mismatches.is_empty(), "{}", mismatches.join("\n"));
}

#[test]
fn every_documented_difference_is_real() {
    let (lizard, ours) = (lizard(), ours());
    let stale: Vec<_> = DIFFERENCES
        .iter()
        .filter(|(path, start, _)| at(&lizard, path, *start) == at(&ours, path, *start))
        .collect();
    assert!(stale.is_empty(), "no longer different: {stale:?}");
}

fn at<'m>(
    functions: &'m BTreeMap<Key, Measured>,
    path: &str,
    start: usize,
) -> Vec<(&'m Key, &'m Measured)> {
    functions
        .iter()
        .filter(|(key, _)| key.0 == path && key.1 == start)
        .collect()
}

fn is_documented((path, start, _): &Key) -> bool {
    DIFFERENCES
        .iter()
        .any(|(each, line, _)| each == path && line == start)
}

fn ours() -> BTreeMap<Key, Measured> {
    let copy = Copied::of(&fixtures(), "parity");
    let root = copy.path();
    tolva_metrics::analyze(root, &tolva_metrics::discover(root, &[]))
        .files
        .into_iter()
        .flat_map(|file| {
            file.functions.into_iter().map(move |each| {
                (
                    (file.path.clone(), each.start, each.name.clone()),
                    measured(&each),
                )
            })
        })
        .collect()
}

fn measured(function: &FunctionMetrics) -> Measured {
    Measured {
        end: function.end,
        nloc: function.nloc,
        cyclomatic: function.cyclomatic,
    }
}

/// Rows of `lizard --csv`: nloc, ccn, tokens, params, length, location, file, name, signature, start, end.
fn lizard() -> BTreeMap<Key, Measured> {
    let text = std::fs::read_to_string(fixtures().join("lizard.csv")).expect("recorded lizard.csv");
    text.lines()
        .map(fields)
        .map(|row| {
            let number = |index: usize| row[index].parse::<usize>().expect("numeric lizard field");
            let measured = Measured {
                end: number(10),
                nloc: number(0),
                cyclomatic: u32::try_from(number(1)).expect("small complexity"),
            };
            ((row[6].clone(), number(9), row[7].clone()), measured)
        })
        .collect()
}

/// The fields of one CSV line; quoted fields may hold commas but, in these fixtures, no quotes.
fn fields(line: &str) -> Vec<String> {
    line.split('"')
        .enumerate()
        .flat_map(|(index, part)| match index % 2 {
            1 => vec![part.to_string()],
            _ => part.split(',').map(str::to_string).collect(),
        })
        .filter(|field| !field.is_empty())
        .collect()
}

fn fixtures() -> std::path::PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures")
}
