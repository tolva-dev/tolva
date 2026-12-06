//! Smells and test cases per language: every directory of `tests/smells/fixtures` finds exactly the smells
//! and test cases its `expected.json` lists, from a copy under real names (`copied`). Regenerate with
//! `BLESS=1 cargo test --test smells` and review the diff by hand.

mod copied;

use copied::Copied;
use serde_json::{Value, json};
use std::path::{Path, PathBuf};

macro_rules! smells {
    ($($language:ident),*) => {
        $(#[test] fn $language() { check(stringify!($language)); })*
    };
}

smells!(javascript, typescript, python, go, rust, java, ruby);

fn check(language: &str) {
    let copy = Copied::of(&fixtures().join(language), &format!("smells-{language}"));
    let root = copy.path();
    let report = tolva_metrics::analyze(root, &tolva_metrics::discover(root, &[]));
    let actual: Vec<Value> = report
        .files
        .iter()
        .map(|file| json!({ "path": file.path, "smells": file.smells, "tests": file.tests }))
        .collect();
    let actual = Value::Array(actual);
    let expected = fixtures().join(language).join("expected.json");
    if std::env::var_os("BLESS").is_some() {
        let text = serde_json::to_string_pretty(&actual).expect("serializable smells");
        std::fs::write(&expected, text + "\n").expect("writable expected.json");
    }
    let text = std::fs::read_to_string(&expected).expect("expected.json next to the fixture");
    let expected: Value = serde_json::from_str(&text).expect("valid expected.json");
    assert_eq!(
        actual, expected,
        "{language} smells differ from expected.json"
    );
}

#[test]
fn a_file_without_smells_or_tests_leaves_them_out() {
    let file = tolva_metrics::analyze_source("a.ts", b"export const a = 1;\n").expect("typescript");
    let json = serde_json::to_value(&file).expect("serializable");
    assert!(json.get("smells").is_none());
    assert!(json.get("tests").is_none());
}

fn fixtures() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/smells/fixtures")
}
