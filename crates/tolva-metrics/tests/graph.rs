//! Golden tests of the import graph: every directory under `graphs` reports exactly as its
//! `expected.json` says. Manifests are stored as `<name>.fixture`, so the repository does not read
//! them as its own, and the test copies each fixture to a temporary directory under their real
//! names. Regenerate with `BLESS=1 cargo test --test graph` and review the diff by hand.

use serde_json::Value;
use std::path::{Path, PathBuf};
use tolva_metrics::graph::{GraphReport, graph};

macro_rules! golden {
    ($($ecosystem:ident),*) => {
        $(#[test] fn $ecosystem() { check(stringify!($ecosystem)); })*
    };
}

golden!(javascript, python, go, rust, java, ruby, classes);

#[test]
fn is_the_same_on_every_run() {
    let runs: Vec<String> = (0..4)
        .map(|_| serde_json::to_string(&report("javascript")).expect("serializable"))
        .collect();
    assert!(runs.windows(2).all(|pair| pair[0] == pair[1]));
}

fn check(ecosystem: &str) {
    let actual = serde_json::to_value(report(ecosystem)).expect("serializable");
    let expected = fixtures().join(ecosystem).join("expected.json");
    if std::env::var_os("BLESS").is_some() {
        let text = serde_json::to_string_pretty(&actual).expect("serializable report");
        std::fs::write(&expected, text + "\n").expect("writable expected.json");
    }
    let text = std::fs::read_to_string(&expected).expect("expected.json next to the fixture");
    let expected: Value = serde_json::from_str(&text).expect("valid expected.json");
    assert_eq!(
        actual, expected,
        "{ecosystem} graph differs from expected.json"
    );
}

fn report(ecosystem: &str) -> GraphReport {
    let root = Path::new(env!("CARGO_TARGET_TMPDIR")).join(format!(
        "tolva-metrics-graph-{}-{ecosystem}-{:?}",
        process_id(),
        std::thread::current().id()
    ));
    let _ = std::fs::remove_dir_all(&root);
    copy(&fixtures().join(ecosystem), &root);
    let report = graph(&root, &tolva_metrics::discover(&root, &[]));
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
    Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/graphs")
}
