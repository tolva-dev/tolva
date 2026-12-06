//! Golden tests: every directory of `tests/apis` reports exactly the signatures and re-exports its
//! `expected.json` says. Manifests and JavaScript and TypeScript sources are stored as
//! `<name>.fixture`, so the repository's own tools (knip and `ESLint`) do not read them, and copied
//! under their real names to a temporary directory, as the graph tests do. Regenerate with
//! `BLESS=1 cargo test --test api` and review the diff by hand.

use serde_json::Value;
use std::path::{Path, PathBuf};

macro_rules! golden {
    ($($language:ident),*) => {
        $(#[test] fn $language() { check(stringify!($language)); })*
    };
}

golden!(javascript, typescript, tsx, python, go, rust, java, ruby);

fn check(language: &str) {
    let actual = serde_json::to_value(report(language)).expect("serializable report");
    let expected = fixtures().join(language).join("expected.json");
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
    let read = tolva_metrics::api::api_source("a.ts", b"const a = 1;\n").expect("TypeScript");
    assert!(read.complete);
    assert_eq!(read.file.map(|file| file.signatures.len()), Some(0));
    assert!(tolva_metrics::api::api_source("a.txt", b"fn a() {}\n").is_none());
}

#[test]
fn keeps_what_it_read_of_a_file_with_syntax_errors_but_marks_it_incomplete() {
    let read = tolva_metrics::api::api_source(
        "a.ts",
        b"export function f() {}\nexport function g(a: number {}\n",
    )
    .expect("TypeScript");
    assert!(!read.complete);
    assert_eq!(read.file.map(|file| file.path), Some("a.ts".to_string()));
}

#[test]
fn reads_typescript_type_only_glob_reexports_as_complete() {
    let incomplete: Vec<&str> = [
        "export type * from './b';\n",
        "export type * as b from './b';\n",
        "export function f() {}\nexport type * from './b';\n",
    ]
    .into_iter()
    .filter(|source| !complete(source))
    .collect();
    assert!(incomplete.is_empty(), "read as incomplete: {incomplete:?}");
}

#[test]
fn still_marks_other_errors_next_to_a_type_only_glob_reexport_incomplete() {
    let accepted: Vec<&str> = [
        "export type * from './b';\nexport function g(a: number {}\n",
        "export type { from './b';\n",
        "export type from './b';\n",
    ]
    .into_iter()
    .filter(|source| complete(source))
    .collect();
    assert!(accepted.is_empty(), "read as complete: {accepted:?}");
}

fn complete(source: &str) -> bool {
    tolva_metrics::api::api_source("a.ts", source.as_bytes())
        .expect("TypeScript")
        .complete
}

fn report(language: &str) -> tolva_metrics::api::ApiReport {
    let root = Path::new(env!("CARGO_TARGET_TMPDIR")).join(format!(
        "tolva-metrics-api-{}-{language}-{:?}",
        process_id(),
        std::thread::current().id()
    ));
    let _ = std::fs::remove_dir_all(&root);
    copy(&fixtures().join(language), &root);
    let report = tolva_metrics::api::api(&root, &tolva_metrics::discover(&root, &[]));
    std::fs::remove_dir_all(&root).expect("removable fixture copy");
    report
}

/// The process id, or 0 on WASI, which has none.
fn process_id() -> u32 {
    #[cfg(not(target_os = "wasi"))]
    return std::process::id();
    #[cfg(target_os = "wasi")]
    return 0;
}

/// Copies `from` to `to`, dropping the `.fixture` suffix of manifests.
fn copy(from: &Path, to: &Path) {
    std::fs::create_dir_all(to).expect("creatable directory");
    std::fs::read_dir(from)
        .expect("readable fixture")
        .map(|entry| entry.expect("readable entry").path())
        .for_each(|path| {
            let name = path.file_name().expect("named").to_string_lossy();
            let target = to.join(name.strip_suffix(".fixture").unwrap_or(&name));
            if path.is_dir() {
                copy(&path, &target);
            } else {
                std::fs::copy(&path, &target).expect("copyable file");
            }
        });
}

fn fixtures() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/apis")
}
