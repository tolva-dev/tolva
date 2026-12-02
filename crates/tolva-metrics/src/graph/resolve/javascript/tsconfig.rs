//! The `paths` of a `tsconfig.json`, following `extends` to the config that sets them.

use super::jsonc;
use crate::graph::resolve::manifests::Manifests;
use crate::graph::resolve::paths::{has_extension, join, parent};
use serde_json::Value;

/// How many `extends` are followed before giving up on a loop.
const MAX_EXTENDS: usize = 8;

/// The `paths` that apply to the files under `dir`, relative to `base`.
pub struct Config {
    dir: String,
    base: String,
    paths: Vec<(String, Vec<String>)>,
}

impl Config {
    /// The paths of the config at `path`, or of the config it extends; none without any.
    pub fn of(manifests: &Manifests, path: &str) -> Option<Self> {
        let found = (0..MAX_EXTENDS)
            .try_fold(path.to_string(), |current, _| {
                match read(manifests, &current) {
                    Some(Read::Paths(config)) => Err(Some(config)),
                    Some(Read::Extends(next)) => Ok(next),
                    None => Err(None),
                }
            })
            .err()
            .flatten()?;
        Some(Self {
            dir: parent(path).to_string(),
            ..found
        })
    }

    pub fn applies_to(&self, path: &str) -> bool {
        self.dir.is_empty() || path.starts_with(&format!("{}/", self.dir))
    }

    /// How deep its directory is: the nearest config applies.
    pub fn depth(&self) -> usize {
        self.dir.len()
    }

    /// The paths `spec` maps to, by every pattern it matches.
    pub fn targets(&self, spec: &str) -> Vec<String> {
        self.paths
            .iter()
            .filter_map(|(pattern, targets)| matched(pattern, spec).map(|rest| (rest, targets)))
            .flat_map(|(rest, targets)| targets.iter().map(move |target| target.replace('*', rest)))
            .filter_map(|target| join(&self.base, &target))
            .collect()
    }
}

enum Read {
    Paths(Config),
    Extends(String),
}

fn read(manifests: &Manifests, path: &str) -> Option<Read> {
    let value = jsonc::parse(manifests.at(path)?)?;
    let dir = parent(path);
    let options = &value["compilerOptions"];
    if let Some(paths) = options["paths"].as_object() {
        return Some(Read::Paths(Config {
            dir: dir.to_string(),
            base: join(dir, options["baseUrl"].as_str().unwrap_or("."))?,
            paths: paths
                .iter()
                .map(|(pattern, targets)| (pattern.clone(), strings(targets)))
                .collect(),
        }));
    }
    let extends = join(
        dir,
        value["extends"]
            .as_str()
            .filter(|each| each.starts_with('.'))?,
    )?;
    Some(Read::Extends(if has_extension(&extends, "json") {
        extends
    } else {
        format!("{extends}.json")
    }))
}

/// The part of `spec` a `*` in `pattern` stands for; empty for an exact match.
fn matched<'s>(pattern: &str, spec: &'s str) -> Option<&'s str> {
    match pattern.split_once('*') {
        Some((prefix, suffix)) => spec.strip_prefix(prefix)?.strip_suffix(suffix),
        None => (pattern == spec).then_some(""),
    }
}

fn strings(value: &Value) -> Vec<String> {
    value.as_array().map_or_default(|items| {
        items
            .iter()
            .filter_map(Value::as_str)
            .map(str::to_string)
            .collect()
    })
}
