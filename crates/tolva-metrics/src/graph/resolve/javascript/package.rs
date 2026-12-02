//! Workspace packages: a bare specifier by the `name` in a `package.json`, to the file its
//! `exports` or entry fields name.

use crate::graph::resolve::paths::{join, parent};
use serde_json::Value;

/// A workspace package: its name, directory, and manifest.
pub struct Package {
    name: String,
    dir: String,
    manifest: Value,
}

impl Package {
    pub fn of(path: &str, text: &str) -> Option<Self> {
        let manifest: Value = serde_json::from_str(text).ok()?;
        Some(Self {
            name: manifest["name"].as_str()?.to_string(),
            dir: parent(path).to_string(),
            manifest,
        })
    }

    /// The file `spec` names when it is this package or a subpath of it; `module` finds the file
    /// a path names.
    pub fn resolve(&self, spec: &str, module: impl Fn(&str) -> Option<String>) -> Option<String> {
        let rest = spec.strip_prefix(self.name.as_str())?;
        if !(rest.is_empty() || rest.starts_with('/')) {
            return None;
        }
        self.entries(&format!(".{rest}"))
            .iter()
            .filter_map(|target| join(&self.dir, target))
            .find_map(|target| module(&target))
    }

    /// What `subpath` (`.` or `./sub`) may name: through `exports`, the entry fields, then the
    /// directory itself, or under `src`.
    fn entries(&self, subpath: &str) -> Vec<String> {
        let fields = ["types", "module", "main"]
            .iter()
            .filter(|_| subpath == ".")
            .filter_map(|field| self.manifest[field].as_str())
            .map(str::to_string);
        exported(&self.manifest["exports"], subpath)
            .into_iter()
            .chain(fields)
            .chain([subpath.to_string(), format!("src/{subpath}")])
            .collect()
    }
}

/// The target `exports` gives `subpath`, through nested conditions.
fn exported(exports: &Value, subpath: &str) -> Option<String> {
    match exports {
        Value::String(target) => (subpath == ".").then(|| target.clone()),
        Value::Object(map) if map.keys().any(|key| key.starts_with('.')) => {
            map.get(subpath).and_then(|value| exported(value, "."))
        }
        Value::Object(map) => ["types", "import", "default", "require", "node"]
            .iter()
            .find_map(|condition| {
                map.get(*condition)
                    .and_then(|value| exported(value, subpath))
            }),
        _ => None,
    }
}
