//! Turning what a file imports into files of the repository or external packages, by the rules of
//! its ecosystem.

mod files;
mod go;
mod java;
mod javascript;

pub(super) mod manifests;
pub mod paths;
mod python;
mod reexports;
mod ruby;
mod rust;
mod target;

use super::extract::{Parsed, Raw};
use crate::language::Resolver;
use files::Files;
use manifests::Manifests;
use reexports::Reexports;
use std::path::Path;
pub use target::Target;

/// Every file of the graph and the ecosystem indexes the resolvers read.
pub struct Workspace {
    files: Files,
    javascript: javascript::Index,
    python: python::Index,
    go: go::Index,
    rust: rust::Index,
    java: java::Index,
    ruby: ruby::Index,
}

impl Workspace {
    /// Indexes the parsed files and the manifests under `root`.
    pub fn of(root: &Path, parsed: &[Parsed]) -> Self {
        let files = Files::of(parsed.iter().map(|file| file.path.clone()));
        let manifests = Manifests::of(root);
        let of = |resolver| paths_of(parsed, resolver);
        Self {
            javascript: javascript::Index::of(&manifests),
            python: python::Index::of(&of(Resolver::Python)),
            go: go::Index::of(&manifests, &of(Resolver::Go)),
            rust: rust::Index::of(
                &manifests,
                &of(Resolver::Rust),
                Reexports::of(in_family(parsed, Resolver::Rust)),
            ),
            java: java::Index::of(parsed),
            ruby: ruby::Index::of(&of(Resolver::Ruby)),
            files,
        }
    }

    /// The targets of one import of `file`; none when it names nothing that can be found.
    pub fn resolve(&self, file: &Parsed, raw: &Raw) -> Vec<Target> {
        let path = file.path.as_str();
        match file.language.language.imports.resolver {
            Resolver::JavaScript => self.javascript.resolve(&self.files, path, raw),
            Resolver::Python => self.python.resolve(&self.files, path, raw),
            Resolver::Go => self.go.resolve(raw),
            Resolver::Rust => self.rust.resolve(&self.files, path, raw),
            Resolver::Java => self.java.resolve(file, raw),
            Resolver::Ruby => self.ruby.resolve(&self.files, path, raw),
        }
    }
}

/// The paths of the files `resolver` resolves for, sorted.
fn paths_of(parsed: &[Parsed], resolver: Resolver) -> Vec<&str> {
    let mut paths: Vec<&str> = in_family(parsed, resolver)
        .map(|file| file.path.as_str())
        .collect();
    paths.sort_unstable();
    paths
}

/// The files `resolver` resolves for.
fn in_family(parsed: &[Parsed], resolver: Resolver) -> impl Iterator<Item = &Parsed> {
    parsed
        .iter()
        .filter(move |file| file.language.language.imports.resolver == resolver)
}
