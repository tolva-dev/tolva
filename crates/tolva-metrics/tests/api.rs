//! Golden tests: every directory of `tests/apis` reports exactly the signatures its
//! `expected.json` says. Regenerate with `BLESS=1 cargo test --test api` and review the diff by hand.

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
    let report = tolva_metrics::api::api(&root, &tolva_metrics::discover(&root, &[]));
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
        "{language} signatures differ from expected.json"
    );
}

#[test]
fn leaves_out_files_without_signatures_and_unsupported_languages() {
    assert_eq!(
        tolva_metrics::api::api_source("a.ts", b"const a = 1;\n").map(|file| file.signatures.len()),
        Some(0)
    );
    assert!(tolva_metrics::api::api_source("a.txt", b"fn a() {}\n").is_none());
}

fn fixtures() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/apis")
}
