//! Repository paths as the graph labels them: relative to the root, `/`-separated.

/// The directory of `path`; empty at the root.
pub fn parent(path: &str) -> &str {
    path.rsplit_once('/').map_or("", |(dir, _)| dir)
}

/// The last segment of `path`.
pub fn base(path: &str) -> &str {
    path.rsplit_once('/').map_or(path, |(_, name)| name)
}

/// `relative` joined to `dir`, with `.` and `..` resolved; none when it leaves the root.
pub fn join(dir: &str, relative: &str) -> Option<String> {
    let parts =
        dir.split('/')
            .chain(relative.split('/'))
            .try_fold(Vec::new(), |mut parts, part| {
                match part {
                    "" | "." => {}
                    ".." => {
                        parts.pop()?;
                    }
                    _ => parts.push(part),
                }
                Some(parts)
            })?;
    Some(parts.join("/"))
}

/// Whether `path` ends with the extension `extension`.
pub fn has_extension(path: &str, extension: &str) -> bool {
    std::path::Path::new(path)
        .extension()
        .is_some_and(|each| each.eq_ignore_ascii_case(extension))
}

/// `path` without its last extension.
pub fn without_extension(path: &str) -> &str {
    match path.rsplit_once('.') {
        Some((stem, _))
            if !stem.ends_with('/') && !stem.is_empty() && !base(path).starts_with('.') =>
        {
            stem
        }
        _ => path,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn joins_relative_paths() {
        assert_eq!(join("src/a", "../b/c.ts").as_deref(), Some("src/b/c.ts"));
        assert_eq!(join("src", "./x").as_deref(), Some("src/x"));
        assert_eq!(join("", "../x"), None);
    }

    #[test]
    fn splits_paths() {
        assert_eq!(parent("src/a/b.ts"), "src/a");
        assert_eq!(parent("b.ts"), "");
        assert_eq!(base("src/a/b.ts"), "b.ts");
        assert_eq!(without_extension("src/a.test.ts"), "src/a.test");
        assert_eq!(without_extension("src/.env"), "src/.env");
    }
}
