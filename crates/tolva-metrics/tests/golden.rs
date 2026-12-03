//! Golden tests: every fixture directory measures exactly as its `expected.json` says.
//! Regenerate with `BLESS=1 cargo test --test golden` and review the diff by hand.

use serde_json::Value;
use std::path::{Path, PathBuf};

macro_rules! golden {
    ($($language:ident),*) => {
        $(#[test] fn $language() { check(stringify!($language)); })*
    };
}

golden!(javascript, typescript, tsx, python, go, rust, java, ruby);

fn check(language: &str) {
    let root = fixtures().join(language);
    let report = tolva_metrics::analyze(&root, &tolva_metrics::discover(&root, &[]));
    let actual = serde_json::to_value(&report).expect("serializable report");
    let expected = root.join("expected.json");
    if std::env::var_os("BLESS").is_some() {
        let text = serde_json::to_string_pretty(&actual).expect("serializable report");
        std::fs::write(&expected, text + "\n").expect("writable expected.json");
    }
    let text = std::fs::read_to_string(&expected).expect("expected.json next to the fixture");
    let expected: Value = serde_json::from_str(&text).expect("valid expected.json");
    assert_eq!(
        actual, expected,
        "{language} metrics differ from expected.json"
    );
}

fn fixtures() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures")
}
