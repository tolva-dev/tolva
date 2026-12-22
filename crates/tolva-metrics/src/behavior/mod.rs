//! Behavior: the entry points a file declares (CLI commands and flags, HTTP routes), found with a
//! tree-sitter query per language, and the names of its test cases, so tolva can tell what a
//! change adds or removes when it compares the base and head.

mod clap;
mod entries;
mod names;
mod queries;
mod report;
mod routes;
mod tables;

pub use report::{BEHAVIOR_SCHEMA_VERSION, BehaviorFile, BehaviorReport, Entry, NamedTest};

use crate::collect::label;
use crate::languages;
use rayon::prelude::*;
use std::path::{Path, PathBuf};

/// The entry points and tests of `files`, labeled relative to `root`; files the engine cannot read
/// or parse without errors are listed as unmeasured, those it parsed kept with what it found.
pub fn behavior(root: &Path, files: &[PathBuf]) -> BehaviorReport {
    let read: Vec<Read> = files
        .par_iter()
        .filter_map(|path| behavior_file(root, path))
        .collect();
    let (mut files, mut unmeasured) = (Vec::new(), Vec::new());
    for each in read {
        if !each.complete {
            unmeasured.push(each.path);
        }
        files.extend(
            each.file
                .filter(|file| !file.entries.is_empty() || !file.tests.is_empty()),
        );
    }
    files.sort_by(|a: &BehaviorFile, b| a.path.cmp(&b.path));
    unmeasured.sort();
    BehaviorReport {
        schema: BEHAVIOR_SCHEMA_VERSION,
        files,
        unmeasured,
    }
}

/// What the engine read of one file.
#[derive(Debug, PartialEq)]
pub struct Read {
    pub path: String,
    /// What it found as far as it parsed; none when it could not be read.
    pub file: Option<BehaviorFile>,
    /// Read and parsed without syntax errors but the tolerated ones.
    pub complete: bool,
}

/// Reads one file, labeled relative to `root`; none for an unsupported language.
pub fn behavior_file(root: &Path, path: &Path) -> Option<Read> {
    let label = label(root, path);
    match std::fs::read(path) {
        Ok(source) => behavior_source(&label, &source),
        Err(error) => {
            languages::for_path(path)?;
            eprintln!("tolva-metrics: skipping {}: {error}", path.display());
            Some(Read {
                path: label,
                file: None,
                complete: false,
            })
        }
    }
}

/// The entry points and tests of `source` as the language its `path` extension names.
pub fn behavior_source(path: &str, source: &[u8]) -> Option<Read> {
    let language = languages::for_path(Path::new(path))?;
    let tree = language.parse(source)?;
    let root = tree.root_node();
    let tests = crate::smells::tests(root, source, language)
        .into_iter()
        .map(|test| NamedTest {
            name: test.name,
            line: test.start,
        })
        .collect();
    let file = BehaviorFile {
        path: path.to_string(),
        language: language.language.id.to_string(),
        entries: entries::entries(root, source, language),
        tests,
    };
    Some(Read {
        path: path.to_string(),
        file: Some(file),
        complete: crate::api::complete(root, source),
    })
}
