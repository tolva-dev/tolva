//! Golden tests: every file of `tests/behavior/<language>` declares exactly the entry points and
//! tests its directory's `expected.json` says. The files are real code from the projects and
//! commits their first line names; JavaScript and TypeScript are stored as `<name>.fixture` so the
//! repository's own tools do not read them. Regenerate with `BLESS=1 cargo test --test behavior`
//! and review the diff by hand.

use serde_json::{Value, json};
use std::path::{Path, PathBuf};
use tolva_metrics::behavior::behavior_source;

macro_rules! golden {
    ($($language:ident),*) => {
        $(#[test] fn $language() { check(stringify!($language)); })*
    };
}

golden!(javascript, typescript, python, go, rust);

fn check(language: &str) {
    let directory = fixtures().join(language);
    let actual = Value::Array(sources(&directory).iter().map(|path| read(path)).collect());
    let expected = directory.join("expected.json");
    if std::env::var_os("BLESS").is_some() {
        let text = serde_json::to_string_pretty(&actual).expect("serializable report");
        std::fs::write(&expected, text + "\n").expect("writable expected.json");
    }
    let text = std::fs::read_to_string(&expected).expect("expected.json next to the fixtures");
    let expected: Value = serde_json::from_str(&text).expect("valid expected.json");
    assert_eq!(
        actual, expected,
        "{language} entries differ from expected.json"
    );
}

fn read(path: &Path) -> Value {
    let name = path
        .file_name()
        .and_then(|name| name.to_str())
        .expect("file name");
    let label = name.trim_end_matches(".fixture");
    let source = std::fs::read(path).expect("readable fixture");
    let read = behavior_source(label, &source).expect("a supported language");
    json!({ "complete": read.complete, "file": read.file })
}

fn sources(directory: &Path) -> Vec<PathBuf> {
    let mut files: Vec<PathBuf> = std::fs::read_dir(directory)
        .expect("fixture directory")
        .map(|entry| entry.expect("directory entry").path())
        .filter(|path| path.file_name().is_some_and(|name| name != "expected.json"))
        .collect();
    files.sort();
    files
}

fn fixtures() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/behavior")
}

#[test]
fn needs_the_framework_imported() {
    let unimported = [
        (
            "client.ts",
            "import axios from 'axios';\naxios.get('/users', { params });\n",
        ),
        (
            "args.py",
            "def setup(parser):\n    parser.add_argument('--force')\n",
        ),
        (
            "http.go",
            "package a\n\nfunc f() { client.Get(\"/x\", nil) }\n",
        ),
        (
            "cli.rs",
            "#[derive(Parser)]\nstruct Cli {\n    #[arg(long)]\n    force: bool,\n}\n",
        ),
    ];
    let found: Vec<(&str, usize)> = unimported
        .into_iter()
        .map(|(path, source)| (path, entries(path, source).len()))
        .filter(|(_, count)| *count > 0)
        .collect();
    assert!(found.is_empty(), "entries without the framework: {found:?}");
}

#[test]
fn leaves_out_what_is_not_an_entry_point() {
    let sources = [
        (
            "app.js",
            "const express = require('express');\napp.get('title');\napp.use('/api', router);\napp.get('*', notFound);\n",
        ),
        ("cli.py", "import argparse\nparser.add_argument('path')\n"),
        (
            "main.go",
            "package main\n\nimport \"flag\"\n\nfunc main() { flag.Parse(); _ = flag.Lookup(\"x\") }\n",
        ),
        (
            "cli.rs",
            "use clap::Parser;\n#[derive(Parser)]\nstruct Cli {\n    path: String,\n    #[command(flatten)]\n    output: Output,\n}\n",
        ),
    ];
    let found: Vec<(&str, usize)> = sources
        .into_iter()
        .map(|(path, source)| (path, entries(path, source).len()))
        .filter(|(_, count)| *count > 0)
        .collect();
    assert!(found.is_empty(), "entries that are not ones: {found:?}");
}

#[test]
fn names_routes_and_flags_as_written() {
    let cases = [
        (
            "main.go",
            "package main\n\nimport \"net/http\"\n\nfunc main() { mux.HandleFunc(\"POST /items/{id}\", h) }\n",
            "POST /items/{id}",
        ),
        (
            "cli.go",
            "package main\n\nimport \"github.com/spf13/cobra\"\n\nfunc init() { cmd.Flags().BoolVarP(&force, \"force\", \"f\", false, \"\") }\n",
            "--force",
        ),
        (
            "cli.rs",
            "use clap::Parser;\n#[derive(Parser)]\nstruct Cli {\n    #[arg(short = 'n', long = \"dry\")]\n    dry_run: bool,\n}\n",
            "--dry",
        ),
        (
            "cli.ts",
            "import { Command, Option } from 'commander';\nprogram.addOption(new Option('-s, --secret'));\n",
            "--secret",
        ),
        (
            "cli.py",
            "import typer\ndef main(force: bool = typer.Option(False, '--force', '-f')): ...\n",
            "--force",
        ),
    ];
    let wrong: Vec<(&str, Vec<String>)> = cases
        .into_iter()
        .map(|(path, source, name)| (name, entries(path, source)))
        .filter(|(name, found)| found.as_slice() != [name.to_string()])
        .collect();
    assert!(wrong.is_empty(), "named otherwise: {wrong:?}");
}

fn entries(path: &str, source: &str) -> Vec<String> {
    behavior_source(path, source.as_bytes())
        .and_then(|read| read.file)
        .map_or_else(Vec::new, |file| {
            file.entries.into_iter().map(|entry| entry.name).collect()
        })
}
