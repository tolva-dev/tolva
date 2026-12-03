//! JavaScript and TypeScript: relative paths, `tsconfig.json` paths, and workspace packages by the
//! names in their `package.json`.

mod jsonc;
mod package;
mod tsconfig;

use super::files::Files;
use super::manifests::Manifests;
use super::paths::{join, parent};
use super::target::{Target, file};
use crate::graph::extract::Raw;
use package::Package;
use tsconfig::Config;

const EXTENSIONS: [&str; 8] = ["ts", "tsx", "mts", "cts", "js", "jsx", "mjs", "cjs"];
/// Output extensions a TypeScript source is imported by (`./a.js` for `a.ts`).
const SOURCES: [(&str, &[&str]); 4] = [
    (".js", &["ts", "tsx"]),
    (".jsx", &["tsx"]),
    (".mjs", &["mts"]),
    (".cjs", &["cts"]),
];

pub struct Index {
    packages: Vec<Package>,
    configs: Vec<Config>,
}

impl Index {
    pub fn of(manifests: &Manifests) -> Self {
        let packages = manifests
            .named("package.json")
            .filter_map(|(path, text)| Package::of(path, text))
            .collect();
        let configs = manifests
            .named("tsconfig.json")
            .filter_map(|(path, _)| Config::of(manifests, path))
            .collect();
        Self { packages, configs }
    }

    pub fn resolve(&self, files: &Files, path: &str, raw: &Raw) -> Vec<Target> {
        let spec = raw.spec.as_str();
        if spec.starts_with('.') {
            return file(join(parent(path), spec).and_then(|base| module(files, &base)));
        }
        self.aliased(files, path, spec)
            .or_else(|| self.workspace_package(files, spec))
            .map_or_else(
                || vec![Target::External(package_name(spec))],
                |found| vec![Target::File(found)],
            )
    }

    /// Through the `paths` of the nearest `tsconfig.json` above `path`.
    fn aliased(&self, files: &Files, path: &str, spec: &str) -> Option<String> {
        let config = self
            .configs
            .iter()
            .filter(|config| config.applies_to(path))
            .max_by_key(|config| config.depth())?;
        config
            .targets(spec)
            .into_iter()
            .find_map(|target| module(files, &target))
    }

    fn workspace_package(&self, files: &Files, spec: &str) -> Option<String> {
        self.packages
            .iter()
            .find_map(|package| package.resolve(spec, |target| module(files, target)))
    }
}

/// The file a module path names: as written, a TypeScript source behind a JavaScript extension,
/// with an extension added, or a directory's index.
pub fn module(files: &Files, base: &str) -> Option<String> {
    let sources = SOURCES.iter().filter_map(|(output, sources)| {
        let stem = base.strip_suffix(output)?;
        Some(sources.iter().map(move |source| format!("{stem}.{source}")))
    });
    let added = EXTENSIONS
        .iter()
        .map(|extension| format!("{base}.{extension}"));
    let index = EXTENSIONS
        .iter()
        .map(|extension| format!("{base}/index.{extension}"));
    files.first(
        std::iter::once(base.to_string())
            .chain(sources.flatten())
            .chain(added)
            .chain(index),
    )
}

/// The package a bare specifier names: `@scope/name` or `name`.
fn package_name(spec: &str) -> String {
    let segments = if spec.starts_with('@') { 2 } else { 1 };
    spec.split('/').take(segments).collect::<Vec<_>>().join("/")
}
