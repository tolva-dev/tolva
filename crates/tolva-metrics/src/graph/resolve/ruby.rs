//! Ruby: `require_relative` from the file's directory, and `require` of a file under a `lib`
//! directory.

use super::files::Files;
use super::paths::{join, parent, without_extension};
use super::target::{Target, file};
use crate::graph::extract::Raw;
use std::collections::HashMap;

pub struct Index {
    libraries: HashMap<String, String>,
}

impl Index {
    /// Each Ruby file under a `lib` directory by its path there, without `.rb`.
    pub fn of(files: &[&str]) -> Self {
        let mut libraries = HashMap::new();
        files
            .iter()
            .filter_map(|path| Some((library_name(path)?, *path)))
            .for_each(|(name, path)| {
                libraries
                    .entry(name.to_string())
                    .or_insert_with(|| path.to_string());
            });
        Self { libraries }
    }

    pub fn resolve(&self, files: &Files, path: &str, raw: &Raw) -> Vec<Target> {
        let spec = raw.spec.trim_end_matches(".rb");
        if raw.via == "require_relative" || spec.starts_with('.') {
            return file(
                join(parent(path), spec).and_then(|base| files.first([format!("{base}.rb")])),
            );
        }
        match self.libraries.get(spec) {
            Some(found) => vec![Target::File(found.clone())],
            None => vec![Target::External(
                spec.split('/').next().unwrap_or(spec).to_string(),
            )],
        }
    }
}

fn library_name(path: &str) -> Option<&str> {
    let relative = match path.rsplit_once("/lib/") {
        Some((_, rest)) => rest,
        None => path.strip_prefix("lib/")?,
    };
    Some(without_extension(relative))
}
