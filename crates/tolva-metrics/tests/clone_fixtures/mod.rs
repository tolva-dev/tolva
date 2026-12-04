//! The duplicate fixtures of `tests/clones`. JavaScript and TypeScript sources are stored as
//! `<name>.fixture`, so the repository's own tools (knip and `ESLint`) do not read them, and copied
//! under their real names to a temporary directory, as the API and graph tests do.

use std::path::{Path, PathBuf};

/// A copy of `tests/clones/<relative>` under real names, removed when dropped.
pub struct Copied(PathBuf);

impl Copied {
    pub fn of(relative: &str) -> Self {
        let root = Path::new(env!("CARGO_TARGET_TMPDIR")).join(format!(
            "tolva-metrics-clones-{}-{}-{:?}",
            relative.replace('/', "-"),
            process_id(),
            std::thread::current().id()
        ));
        let _ = std::fs::remove_dir_all(&root);
        copy(&fixtures().join(relative), &root);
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

/// The checked-in fixtures, for the files the tests read and write as they are.
pub fn fixtures() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/clones")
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
