//! Rust: `mod a;` declarations by the module file rules, and `use` paths through `crate`, `self`,
//! `super`, a child module, or a crate of the workspace by its `Cargo.toml` name; paths in code
//! through `crate`, `self`, and `super` the same way, except to an enclosing module. An item a
//! module re-exports (`pub use cart::Cart;` in `lib.rs`) resolves to the module that defines it.

use super::files::Files;
use super::manifests::Manifests;
use super::paths::{base, join, parent, without_extension};
use super::reexports::Reexports;
use super::target::{Target, file};
use crate::graph::extract::Raw;
use std::collections::HashMap;

const ROOTS: [&str; 3] = ["lib.rs", "main.rs", "mod.rs"];
/// Re-exports followed at most, past which a loop of them stops.
const HOPS: usize = 8;

pub struct Index {
    /// Workspace crates by name (`-` as `_`), each the `src` directory of its root.
    crates: HashMap<String, String>,
    /// Each module file by its crate's `src` directory and its path in the crate (`a::b`).
    modules: HashMap<(String, String), String>,
    sources: Vec<String>,
    reexports: Reexports,
}

impl Index {
    pub fn of(manifests: &Manifests, files: &[&str], reexports: Reexports) -> Self {
        let named: Vec<(String, String)> = manifests
            .named("Cargo.toml")
            .filter_map(|(path, text)| Some((crate_name(text)?, join(parent(path), "src")?)))
            .collect();
        let sources: Vec<String> = named.iter().map(|(_, src)| src.clone()).collect();
        let mut modules = HashMap::new();
        files
            .iter()
            .filter_map(|path| Some((location(&sources, path)?, *path)))
            .map(|((src, module), path)| ((src, module.join("::")), path))
            .for_each(|(key, path)| {
                modules.entry(key).or_insert_with(|| path.to_string());
            });
        Self {
            crates: named
                .into_iter()
                .map(|(name, src)| (name.replace('-', "_"), src))
                .collect(),
            modules,
            sources,
            reexports,
        }
    }

    pub fn resolve(&self, files: &Files, path: &str, raw: &Raw) -> Vec<Target> {
        if raw.via == "mod" {
            let dir = module_dir(&self.sources, path);
            return file(files.first([
                format!("{dir}/{}.rs", raw.spec),
                format!("{dir}/{}/mod.rs", raw.spec),
            ]));
        }
        let segments: Vec<&str> = raw.spec.split("::").filter(|each| *each != "*").collect();
        match self.start(path, &segments, raw.nesting) {
            Some(start) => file(
                self.longest(&start)
                    .map(|found| self.defining(&found, HOPS))
                    .filter(|found| !(raw.reference && self.encloses(found, path))),
            ),
            None => vec![Target::External(
                segments.first().copied().unwrap_or_default().to_string(),
            )],
        }
    }

    /// Where a path starts: `crate`, `self`, `super` (past the `nesting` inline modules around it,
    /// which are part of the file), a child module, or another crate.
    fn start<'s>(&self, path: &str, segments: &[&'s str], nesting: usize) -> Option<Start<'s>> {
        let (src, current) =
            location(&self.sources, path).unwrap_or_else(|| (path.to_string(), Vec::new()));
        let first = *segments.first()?;
        let supers = segments.iter().take_while(|each| **each == "super").count();
        let start = |src: &str, module: Vec<String>, rest: &[&'s str]| Start {
            src: src.to_string(),
            module,
            rest: rest.to_vec(),
        };
        let child = [current.clone(), vec![first.to_string()]].concat();
        match first {
            "crate" => Some(start(&src, Vec::new(), &segments[1..])),
            "self" => Some(start(&src, current, &segments[1..])),
            "super" => {
                let kept = current.len().saturating_sub(supers.saturating_sub(nesting));
                Some(start(&src, current[..kept].to_vec(), &segments[supers..]))
            }
            _ if self.module(&src, &child).is_some() => Some(start(&src, current, segments)),
            _ => self
                .crates
                .get(first)
                .map(|other| start(other, Vec::new(), &segments[1..])),
        }
    }

    /// The module file of the longest prefix of the path that is one, with the rest of the path.
    fn longest(&self, start: &Start) -> Option<Found> {
        (0..=start.rest.len()).rev().find_map(|length| {
            let path: Vec<String> = start
                .module
                .iter()
                .cloned()
                .chain(start.rest[..length].iter().map(|each| (*each).to_string()))
                .collect();
            self.module(&start.src, &path).map(|file| Found {
                file,
                rest: start.rest[length..]
                    .iter()
                    .map(|each| (*each).to_string())
                    .collect(),
            })
        })
    }

    /// The file that defines what the path names: through the module's re-export of its first
    /// item to a file of the repository, up to `hops` times, else the module file itself.
    fn defining(&self, found: &Found, hops: usize) -> String {
        let through = |spec: &str| {
            let segments: Vec<&str> = spec
                .split("::")
                .chain(found.rest[1..].iter().map(String::as_str))
                .collect();
            self.longest(&self.start(&found.file, &segments, 0)?)
        };
        found
            .rest
            .first()
            .filter(|_| hops > 0)
            .and_then(|name| self.reexports.from(&found.file, name))
            .and_then(through)
            .filter(|next| next.file != found.file)
            .map_or_else(|| found.file.clone(), |next| self.defining(&next, hops - 1))
    }

    /// Whether `module` is an enclosing module of `path`, which declares it: a path in code to
    /// one of its items is part of the module tree rather than a dependency.
    fn encloses(&self, module: &str, path: &str) -> bool {
        match (
            location(&self.sources, module),
            location(&self.sources, path),
        ) {
            (Some((outer, parent)), Some((inner, child))) => {
                outer == inner && parent.len() < child.len() && child.starts_with(&parent)
            }
            _ => false,
        }
    }

    fn module(&self, src: &str, path: &[String]) -> Option<String> {
        self.modules
            .get(&(src.to_string(), path.join("::")))
            .cloned()
    }
}

/// A `use` path split at where it starts.
struct Start<'s> {
    src: String,
    module: Vec<String>,
    rest: Vec<&'s str>,
}

/// A module file a path reaches and the segments past it.
struct Found {
    file: String,
    rest: Vec<String>,
}

/// The `src` directory a file is under and its module path there; none outside every crate.
fn location(sources: &[String], path: &str) -> Option<(String, Vec<String>)> {
    let src = sources
        .iter()
        .filter(|src| path.starts_with(&format!("{src}/")))
        .max_by_key(|src| src.len())?;
    let relative = without_extension(&path[src.len() + 1..]);
    let mut segments: Vec<String> = relative.split('/').map(str::to_string).collect();
    if segments.last().is_some_and(|last| last == "mod") || matches!(relative, "lib" | "main") {
        segments.pop();
    }
    Some((src.clone(), segments))
}

/// The directory a file's `mod a;` declarations live in.
fn module_dir(sources: &[String], path: &str) -> String {
    if ROOTS.contains(&base(path)) || location(sources, path).is_none() {
        parent(path).to_string()
    } else {
        without_extension(path).to_string()
    }
}

/// `name` under `[package]`.
fn crate_name(text: &str) -> Option<String> {
    let mut section = "";
    text.lines().map(str::trim).find_map(|line| {
        if line.starts_with('[') {
            section = line;
            return None;
        }
        let (key, value) = line.split_once('=')?;
        (section == "[package]" && key.trim() == "name")
            .then(|| value.trim().trim_matches('"').to_string())
    })
}
