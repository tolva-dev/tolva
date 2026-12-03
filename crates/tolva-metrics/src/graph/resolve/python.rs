//! Python: package-relative imports, and absolute imports of the repository's own modules by
//! their dotted names.

use super::files::Files;
use super::paths::{join, parent, without_extension};
use super::target::{Target, file};
use crate::graph::extract::Raw;
use std::collections::{HashMap, HashSet};

pub struct Index {
    modules: HashMap<String, String>,
}

impl Index {
    /// Each Python file by its dotted names: from its outermost package (directories with an
    /// `__init__.py`), from the root, and from a `src` directory.
    pub fn of(files: &[&str]) -> Self {
        let set: HashSet<&str> = files.iter().copied().collect();
        let mut modules = HashMap::new();
        files
            .iter()
            .flat_map(|path| names(path, &set).into_iter().map(move |name| (name, *path)))
            .for_each(|(name, path)| {
                modules.entry(name).or_insert_with(|| path.to_string());
            });
        Self { modules }
    }

    pub fn resolve(&self, files: &Files, path: &str, raw: &Raw) -> Vec<Target> {
        if raw.spec.starts_with('.') {
            relative(files, path, raw)
        } else {
            self.absolute(&raw.spec, &raw.names)
        }
    }

    /// `import a.b` or `from a import b`: the module `a.b` where it is one, else `a`, else the
    /// top-level package from outside.
    fn absolute(&self, spec: &str, names: &[String]) -> Vec<Target> {
        let submodules: Vec<Target> = names
            .iter()
            .filter_map(|name| self.modules.get(&format!("{spec}.{name}")))
            .map(|found| Target::File(found.clone()))
            .collect();
        if !submodules.is_empty() {
            return submodules;
        }
        self.modules.get(spec).map_or_else(
            || {
                vec![Target::External(
                    spec.split('.').next().unwrap_or(spec).to_string(),
                )]
            },
            |found| vec![Target::File(found.clone())],
        )
    }
}

/// `from .a import b`: the submodule `b` of `a` where it is one, else `a` itself.
fn relative(files: &Files, path: &str, raw: &Raw) -> Vec<Target> {
    let dots = raw.spec.chars().take_while(|c| *c == '.').count();
    let up = "../".repeat(dots - 1);
    let rest = raw.spec[dots..].replace('.', "/");
    let Some(base) = join(parent(path), &format!("{up}{rest}")) else {
        return Vec::new();
    };
    let named: Vec<Target> = raw
        .names
        .iter()
        .filter_map(|name| module_file(files, &join(&base, name)?))
        .map(Target::File)
        .collect();
    if named.is_empty() {
        file(module_file(files, &base))
    } else {
        named
    }
}

fn module_file(files: &Files, base: &str) -> Option<String> {
    files.first([
        format!("{base}.py"),
        format!("{base}.pyi"),
        format!("{base}/__init__.py"),
    ])
}

/// The dotted names `path` is imported by.
fn names(path: &str, files: &HashSet<&str>) -> Vec<String> {
    let stem = without_extension(path);
    let stem = stem.strip_suffix("/__init__").unwrap_or(stem);
    let package_root = std::iter::successors(Some(parent(path)), |dir| {
        (!dir.is_empty()).then(|| parent(dir))
    })
    .take_while(|dir| !dir.is_empty() && files.contains(format!("{dir}/__init__.py").as_str()))
    .last()
    .map(parent);
    [package_root, Some(""), Some("src")]
        .into_iter()
        .flatten()
        .filter_map(|root| relative_to(stem, root))
        .map(|rest| rest.replace('/', "."))
        .collect()
}

fn relative_to<'p>(path: &'p str, root: &str) -> Option<&'p str> {
    if root.is_empty() {
        return Some(path);
    }
    path.strip_prefix(root)?.strip_prefix('/')
}
