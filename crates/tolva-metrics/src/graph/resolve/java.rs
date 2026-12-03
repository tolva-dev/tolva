//! Java: imports by fully qualified class name, and package wildcards, from the `package` each file
//! declares.

use super::paths::{base, without_extension};
use super::target::{Target, file as file_target};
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
            let name = qualified(&package, without_extension(base(&file.path)));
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
    pub fn resolve(&self, file: &Parsed, raw: &Raw) -> Vec<Target> {
        if raw.reference {
            return self.same_package(file, &raw.spec);
        }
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

    /// The class of the file's own package that `name` refers to, unless a single-type import
    /// names another class by it.
    fn same_package(&self, file: &Parsed, name: &str) -> Vec<Target> {
        let imported = file.imports.iter().any(|raw| {
            !raw.reference && raw.spec.rsplit('.').next() == Some(name) && raw.spec.contains('.')
        });
        let package = file.package.as_deref().unwrap_or_default();
        let class = qualified(package, name);
        file_target(self.classes.get(&class).filter(|_| !imported).cloned())
    }
}

/// `package.name`, or `name` in the default package.
fn qualified(package: &str, name: &str) -> String {
    if package.is_empty() {
        name.to_string()
    } else {
        format!("{package}.{name}")
    }
}
