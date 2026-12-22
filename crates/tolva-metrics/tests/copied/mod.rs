//! Fixture directories copied under real names. JavaScript and TypeScript sources are stored as
//! `<name>.fixture`, so the repository's own tools (knip and `ESLint`) do not read them, and the
//! tests measure a copy in a temporary directory, as the API, graph, and duplicate tests do.

use std::path::{Path, PathBuf};

/// A copy of a fixture directory under real names, removed when dropped.
pub struct Copied(PathBuf);

impl Copied {
    /// Copies `from`, named `name` among the copies of this process and thread.
    pub fn of(from: &Path, name: &str) -> Self {
        let root = Path::new(env!("CARGO_TARGET_TMPDIR")).join(format!(
            "tolva-metrics-{name}-{}-{:?}",
            process_id(),
            std::thread::current().id()
        ));
        let _ = std::fs::remove_dir_all(&root);
        copy(from, &root);
        Self(root)
    }

    pub fn path(&self) -> &Path {
        &self.0
    }
}

impl Drop for Copied {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

/// The process id, or 0 on WASI, which has none.
fn process_id() -> u32 {
    #[cfg(not(target_os = "wasi"))]
    return std::process::id();
    #[cfg(target_os = "wasi")]
    return 0;
}

/// Copies `from` to `to`, dropping the `.fixture` suffix of sources.
fn copy(from: &Path, to: &Path) {
    std::fs::create_dir_all(to).expect("creatable directory");
    std::fs::read_dir(from)
        .expect("readable fixture")
        .map(|entry| entry.expect("readable entry").path())
        .for_each(|path| {
            let name = path.file_name().expect("named").to_string_lossy();
            let target = to.join(name.strip_suffix(".fixture").unwrap_or(&name));
            if path.is_dir() {
                copy(&path, &target);
            } else {
                std::fs::copy(&path, &target).expect("copyable file");
            }
        });
}
