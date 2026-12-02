//! Choosing the files to measure: walked directories or a list of changed files.

use crate::languages;
use ignore::WalkBuilder;
use std::path::{Path, PathBuf};

/// Supported files under each input (a file or a directory, relative to `root`), honoring
/// `.gitignore`; the root itself when there are no inputs.
pub fn discover(root: &Path, inputs: &[PathBuf]) -> Vec<PathBuf> {
    let starts = if inputs.is_empty() {
        vec![root.to_path_buf()]
    } else {
        inputs.iter().map(|input| root.join(input)).collect()
    };
    let mut files: Vec<PathBuf> = starts
        .iter()
        .flat_map(|start| walk(start))
        .filter(|path| supported(path))
        .collect();
    files.sort();
    files.dedup();
    files
}

/// The supported files that still exist among `list`: one path per line, relative to `root`, such
/// as the output of `git diff --name-only`.
pub fn changed(root: &Path, list: &str) -> Vec<PathBuf> {
    let mut files: Vec<PathBuf> = list
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty())
        .map(|line| root.join(line))
        .filter(|path| path.is_file() && supported(path))
        .collect();
    files.sort();
    files.dedup();
    files
}

/// `path` relative to `root` with `/` separators, as reports show it.
pub fn label(root: &Path, path: &Path) -> String {
    let relative = path.strip_prefix(root).unwrap_or(path);
    relative
        .components()
        .filter(|part| !matches!(part, std::path::Component::CurDir))
        .map(|part| part.as_os_str().to_string_lossy())
        .collect::<Vec<_>>()
        .join("/")
}

fn walk(start: &Path) -> Vec<PathBuf> {
    if start.is_file() {
        return vec![start.to_path_buf()];
    }
    WalkBuilder::new(start)
        .require_git(false)
        .build()
        .filter_map(Result::ok)
        .filter(|entry| entry.file_type().is_some_and(|kind| kind.is_file()))
        .map(ignore::DirEntry::into_path)
        .collect()
}

fn supported(path: &Path) -> bool {
    languages::for_path(path).is_some()
}
