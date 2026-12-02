//! Golden tests of `history`: a repository built here with fixed authors and dates reports exactly
//! as `tests/history/expected.json` says. Regenerate with `BLESS=1 cargo test --test history` and
//! review the diff by hand. Not on WASI: the fixture is built with `git`, and gitoxide cannot read
//! objects there, so the WebAssembly build has no history.
#![cfg(not(target_os = "wasi"))]

use serde_json::Value;
use std::path::{Path, PathBuf};
use std::process::Command;
use tolva_metrics::history::{HistoryReport, Options, history};

const DAY: i64 = 86_400;
const START: i64 = 1_767_225_600; // 2026-01-01T00:00:00Z

#[test]
fn reports_the_fixture_as_expected() {
    let repo = fixture("golden");
    let actual = serde_json::to_value(report(&repo, &Options::default())).expect("serializable");
    let expected = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/history/expected.json");
    if std::env::var_os("BLESS").is_some() {
        let text = serde_json::to_string_pretty(&actual).expect("serializable report");
        std::fs::write(&expected, text + "\n").expect("writable expected.json");
    }
    let text = std::fs::read_to_string(&expected).expect("expected.json");
    let expected: Value = serde_json::from_str(&text).expect("valid expected.json");
    assert_eq!(actual, expected, "history differs from expected.json");
}

#[test]
fn anchors_the_window_at_the_head_commit_not_the_clock() {
    let repo = fixture("window");
    let options = Options {
        days: 1,
        ..Options::default()
    };
    let report = report(&repo, &options);
    assert_eq!(report.commits, 1);
    assert_eq!(report.since, report.head_time - DAY);
    assert_eq!(paths(&report), ["README.md", "src/legacy.py"]);
}

#[test]
fn reads_the_window_of_another_revision() {
    let repo = fixture("revision");
    let options = Options {
        rev: "HEAD~3".to_string(),
        ..Options::default()
    };
    let report = report(&repo, &options);
    assert_eq!(report.head_time, START + 20 * DAY);
    assert_eq!(report.commits, 3);
}

#[test]
fn ignores_the_working_tree() {
    let repo = fixture("worktree");
    let before = report(&repo, &Options::default());
    std::fs::write(repo.join("src/app.ts"), "export const changed = 1;\n").expect("writable");
    std::fs::write(repo.join(".mailmap"), "").expect("writable");
    assert_eq!(report(&repo, &Options::default()), before);
}

fn report(repo: &Path, options: &Options) -> HistoryReport {
    history(repo, options).expect("history of the fixture")
}

fn paths(report: &HistoryReport) -> Vec<&str> {
    report.files.iter().map(|file| file.path.as_str()).collect()
}

/// A repository of seven commits: one before the window, a side branch merged back, a binary
/// file, a deletion, and a `.mailmap` joining two addresses of one author.
fn fixture(name: &str) -> PathBuf {
    let dir = Path::new(env!("CARGO_TARGET_TMPDIR"))
        .join("history")
        .join(name);
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).expect("fixture directory");
    git(&dir, &["init", "--quiet", "--initial-branch=main"], None);
    commit(
        &dir,
        -200,
        ALICE,
        &[("src/legacy.py", LEGACY), ("old.txt", "old\n")],
    );
    commit(
        &dir,
        0,
        ALICE,
        &[("src/app.ts", &app(1)), ("src/util.ts", &util(1))],
    );
    commit(
        &dir,
        10,
        BOB,
        &[("src/app.ts", &app(2)), ("src/util.ts", &util(2))],
    );
    commit(
        &dir,
        20,
        BOB_ALIAS,
        &[("src/app.ts", &app(3)), ("src/util.ts", &util(3))],
    );
    git(&dir, &["checkout", "--quiet", "-b", "side"], None);
    commit(
        &dir,
        25,
        CAROL,
        &[("src/util.ts", &util(4)), ("logo.bin", "\0\x01\x02\n")],
    );
    git(&dir, &["checkout", "--quiet", "main"], None);
    commit(
        &dir,
        30,
        ALICE,
        &[("src/app.ts", &app(4)), (".mailmap", MAILMAP)],
    );
    let when = Some((30 * DAY + 3600, ALICE));
    git(
        &dir,
        &["merge", "--quiet", "--no-ff", "-m", "merge side", "side"],
        when,
    );
    std::fs::remove_file(dir.join("old.txt")).expect("removable");
    commit(
        &dir,
        40,
        CAROL,
        &[
            ("README.md", "# fixture\n"),
            ("src/legacy.py", &format!("{LEGACY}# touched\n")),
        ],
    );
    dir
}

type Author = (&'static str, &'static str);
const ALICE: Author = ("Alice", "alice@example.com");
const BOB: Author = ("Bob", "bob@example.com");
const BOB_ALIAS: Author = ("Bob", "Bob@Laptop.local");
const CAROL: Author = ("Carol", "carol@example.com");
const MAILMAP: &str = "Bob <bob@example.com> <bob@laptop.local>\n";
const LEGACY: &str = "def legacy(x):\n    if x:\n        return 1\n    return 0\n";

fn app(version: usize) -> String {
    let branches = (0..version)
        .map(|n| format!("  if (x === {n}) return {n};"))
        .collect::<Vec<_>>()
        .join("\n");
    format!("export function app(x: number): number {{\n{branches}\n  return -1;\n}}\n")
}

fn util(version: usize) -> String {
    format!("export function util(x: number): number {{\n  return x > {version} ? x : 0;\n}}\n")
}

fn commit(dir: &Path, day: i64, author: Author, files: &[(&str, &str)]) {
    for (path, content) in files {
        let path = dir.join(path);
        std::fs::create_dir_all(path.parent().expect("parent")).expect("directory");
        std::fs::write(path, content).expect("writable fixture file");
    }
    git(dir, &["add", "--all"], None);
    let message = format!("day {day}");
    git(
        dir,
        &["commit", "--quiet", "-m", &message],
        Some((day * DAY, author)),
    );
}

fn git(dir: &Path, args: &[&str], when: Option<(i64, Author)>) {
    let (offset, (name, email)) = when.unwrap_or((0, ALICE));
    let date = format!("@{} +0000", START + offset);
    let status = Command::new("git")
        .args([
            "-c",
            "commit.gpgsign=false",
            "-c",
            "core.hooksPath=/dev/null",
        ])
        .args(args)
        .current_dir(dir)
        .env("GIT_CONFIG_NOSYSTEM", "1")
        .env("GIT_CONFIG_GLOBAL", "/dev/null")
        .env("GIT_AUTHOR_NAME", name)
        .env("GIT_AUTHOR_EMAIL", email)
        .env("GIT_AUTHOR_DATE", &date)
        .env("GIT_COMMITTER_NAME", name)
        .env("GIT_COMMITTER_EMAIL", email)
        .env("GIT_COMMITTER_DATE", &date)
        .status()
        .expect("git runs");
    assert!(status.success(), "git {args:?} failed");
}
