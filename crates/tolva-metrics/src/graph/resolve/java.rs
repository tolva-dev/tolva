//! Java: imports by fully qualified class name, and package wildcards, from the `package` each file
//! declares.

use super::paths::{base, without_extension};
use super::target::Target;
use crate::graph::extract::{Parsed, Raw};
use crate::language::Resolver;
use std::collections::{BTreeMap, HashMap};

#[derive(Default)]
pub struct Index {
    classes: HashMap<String, String>,
    packages: BTreeMap<String, Vec<String>>,
}

impl Index {
    /// Each Java file by its package and file name (`a.b.C`), and each package's files.
    pub fn of(parsed: &[Parsed]) -> Self {
        let mut java: Vec<&Parsed> = parsed
            .iter()
            .filter(|file| file.language.language.imports.resolver == Resolver::Java)
            .collect();
        java.sort_by(|a, b| a.path.cmp(&b.path));
        java.iter().fold(Self::default(), |mut index, file| {
            let package = file.package.clone().unwrap_or_default();
            let class = without_extension(base(&file.path));
            let name = if package.is_empty() {
                class.to_string()
            } else {
                format!("{package}.{class}")
            };
            index
                .classes
                .entry(name)
                .or_insert_with(|| file.path.clone());
            index
                .packages
                .entry(package)
                .or_default()
                .push(file.path.clone());
            index
        })
    }

    /// The class an import names (or its outer class for a nested or static member), or every
    /// file of a package for `a.b.*`; the package from outside otherwise.
    pub fn resolve(&self, raw: &Raw) -> Vec<Target> {
        if let Some(package) = raw.spec.strip_suffix(".*") {
            let files = self.packages.get(package).cloned().unwrap_or_default();
            let class = self.classes.get(package).cloned();
            return match (files.is_empty(), class) {
                (false, _) => files.into_iter().map(Target::File).collect(),
                (true, Some(class)) => vec![Target::File(class)],
                (true, None) => vec![Target::External(package.to_string())],
            };
        }
        let segments: Vec<&str> = raw.spec.split('.').collect();
        (1..=segments.len())
            .rev()
            .find_map(|length| self.classes.get(&segments[..length].join(".")))
            .map_or_else(
                || {
                    vec![Target::External(
                        segments[..segments.len().saturating_sub(1)].join("."),
                    )]
                },
                |found| vec![Target::File(found.clone())],
            )
    }
}
