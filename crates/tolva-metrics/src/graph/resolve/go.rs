//! Go: imports under a module path from a `go.mod` are the package directory's files.

use super::manifests::Manifests;
use super::paths::{join, parent};
use super::target::Target;
use crate::graph::extract::Raw;
use std::collections::BTreeMap;

pub struct Index {
    modules: Vec<(String, String)>,
    packages: BTreeMap<String, Vec<String>>,
}

impl Index {
    /// The modules of every `go.mod` by their directories, and the non-test files of each package.
    pub fn of(manifests: &Manifests, files: &[&str]) -> Self {
        let modules = manifests
            .named("go.mod")
            .filter_map(|(path, text)| Some((module_path(text)?, parent(path).to_string())))
            .collect();
        let packages = files
            .iter()
            .filter(|path| !path.ends_with("_test.go"))
            .fold(BTreeMap::new(), |mut packages, path| {
                packages
                    .entry(parent(path).to_string())
                    .or_insert_with(Vec::new)
                    .push((*path).to_string());
                packages
            });
        Self { modules, packages }
    }

    /// Every file of the package an import names, or the import path itself from outside.
    pub fn resolve(&self, raw: &Raw) -> Vec<Target> {
        let spec = raw.spec.as_str();
        let local = self
            .modules
            .iter()
            .filter_map(|(module, dir)| {
                let rest = spec.strip_prefix(module.as_str())?;
                (rest.is_empty() || rest.starts_with('/'))
                    .then(|| (module.len(), join(dir, rest.trim_start_matches('/'))))
            })
            .max_by_key(|(length, _)| *length)
            .and_then(|(_, dir)| dir);
        match local {
            Some(dir) => self
                .packages
                .get(&dir)
                .map_or_default(|files| files.iter().cloned().map(Target::File).collect()),
            None => vec![Target::External(spec.to_string())],
        }
    }
}

fn module_path(text: &str) -> Option<String> {
    text.lines()
        .find_map(|line| line.trim().strip_prefix("module "))
        .map(|path| path.trim().trim_matches('"').to_string())
}
