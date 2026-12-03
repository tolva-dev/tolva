//! Golden tests of duplicate detection: every directory under `clones` reports exactly
//! as its `expected.json` says. Regenerate with `BLESS=1 cargo test --test duplicates` and review
//! the diff by hand.

use serde_json::Value;
use std::path::{Path, PathBuf};
use tolva_metrics::duplicates::{Abstraction, DuplicatesReport, Options, duplicates};

macro_rules! golden {
    ($($language:ident),*) => {
        $(#[test] fn $language() { check(stringify!($language)); })*
    };
}

golden!(javascript, typescript, tsx, python, go, rust, java, ruby);

#[test]
fn abstracted_identifiers_and_literals_match_renamed_copies() {
    let abstraction = Abstraction {
        identifiers: true,
        literals: true,
    };
    let report = report(
        "typescript",
        &Options {
            abstraction,
            ..Options::default()
        },
    );
    let paths = |report: &DuplicatesReport| -> Vec<String> {
        report
            .groups
            .iter()
            .flat_map(|g| &g.locations)
            .map(|l| l.path.clone())
            .collect()
    };
    assert!(paths(&report).contains(&"renamed.ts".to_string()));
    assert!(
        !paths(&self::report("typescript", &Options::default()))
            .contains(&"renamed.ts".to_string())
    );
}

#[test]
fn is_the_same_on_every_run() {
    let options = Options {
        min_tokens: 10,
        min_lines: 1,
        ..Options::default()
    };
    let runs: Vec<String> = (0..4)
        .map(|_| serde_json::to_string(&report("typescript", &options)).expect("serializable"))
        .collect();
    assert!(runs.windows(2).all(|pair| pair[0] == pair[1]));
}

fn check(language: &str) {
    let actual = serde_json::to_value(report(language, &Options::default())).expect("serializable");
    let expected = fixtures().join(language).join("expected.json");
    if std::env::var_os("BLESS").is_some() {
        let text = serde_json::to_string_pretty(&actual).expect("serializable report");
        std::fs::write(&expected, text + "\n").expect("writable expected.json");
    }
    let text = std::fs::read_to_string(&expected).expect("expected.json next to the fixture");
    let expected: Value = serde_json::from_str(&text).expect("valid expected.json");
    assert_eq!(
        actual, expected,
        "{language} duplicates differ from expected.json"
    );
}

fn report(language: &str, options: &Options) -> DuplicatesReport {
    let root = fixtures().join(language);
    duplicates(&root, &tolva_metrics::discover(&root, &[]), options)
}

fn fixtures() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/clones")
}
