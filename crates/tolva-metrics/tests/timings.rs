//! `--timings`: per-phase durations on stderr, the report on stdout unchanged.
#![cfg(not(target_family = "wasm"))]

use serde_json::Value;
use std::path::Path;
use std::process::Command;

fn run(args: &[&str]) -> (String, String) {
    let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/rust");
    let output = Command::new(env!("CARGO_BIN_EXE_tolva-metrics"))
        .args(args)
        .arg("--root")
        .arg(root)
        .output()
        .expect("the engine runs");
    assert!(output.status.success(), "{args:?} failed");
    let text = |bytes: Vec<u8>| String::from_utf8(bytes).expect("UTF-8 output");
    (text(output.stdout), text(output.stderr))
}

#[test]
fn writes_phase_durations_to_stderr_only() {
    for subcommand in [&[][..], &["duplicates"], &["graph"], &["api"]] {
        let (plain, _) = run(subcommand);
        let (timed, stderr) = run(&[subcommand, &["--timings"]].concat());
        assert_eq!(plain, timed, "{subcommand:?} report changed");
        let timings: Value = serde_json::from_str(stderr.trim()).expect("JSON on stderr");
        let phases = timings["timings"]["phases"].as_object().expect("phases");
        assert!(phases.contains_key("parse"), "{subcommand:?}: {phases:?}");
        assert!(timings["timings"]["total_ms"].as_f64().is_some());
    }
}

#[test]
fn writes_nothing_to_stderr_without_the_flag() {
    assert_eq!(run(&[]).1, "");
}
