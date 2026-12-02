//! The manifests resolution reads: `package.json`, `tsconfig.json`, `go.mod`, and `Cargo.toml`.

use crate::collect::label;
use ignore::WalkBuilder;
use std::path::Path;

/// Each manifest under the root by its path, honoring `.gitignore` and skipping `node_modules`.
pub struct Manifests {
    files: Vec<(String, String)>,
}

impl Manifests {
    pub fn of(root: &Path) -> Self {
        let mut files: Vec<(String, String)> = WalkBuilder::new(root)
            .require_git(false)
            .filter_entry(|entry| entry.file_name() != "node_modules")
            .build()
            .filter_map(Result::ok)
            .filter(|entry| entry.file_type().is_some_and(|kind| kind.is_file()))
            .filter(|entry| is_manifest(&entry.file_name().to_string_lossy()))
            .filter_map(|entry| {
                let text = std::fs::read_to_string(entry.path()).ok()?;
                Some((label(root, entry.path()), text))
            })
            .collect();
        files.sort();
        Self { files }
    }

    /// The manifests named `name`, as (path, text), by path.
    pub fn named<'m>(&'m self, name: &'m str) -> impl Iterator<Item = (&'m str, &'m str)> {
        self.files
            .iter()
            .filter(move |(path, _)| super::paths::base(path) == name)
            .map(|(path, text)| (path.as_str(), text.as_str()))
    }

    /// The text of the manifest at `path`.
    pub fn at(&self, path: &str) -> Option<&str> {
        self.files
            .iter()
            .find(|(each, _)| each == path)
            .map(|(_, text)| text.as_str())
    }
}

fn is_manifest(name: &str) -> bool {
    matches!(name, "package.json" | "go.mod" | "Cargo.toml")
        || (name.starts_with("tsconfig") && super::paths::has_extension(name, "json"))
}
