//! What one import resolves to.

#[derive(Debug, PartialEq, Eq)]
pub enum Target {
    /// A file of the repository, by its path.
    File(String),
    /// A package from outside, by the name its ecosystem knows it by.
    External(String),
}

/// One file target, or none.
pub fn file(path: Option<String>) -> Vec<Target> {
    path.map(Target::File).into_iter().collect()
}
