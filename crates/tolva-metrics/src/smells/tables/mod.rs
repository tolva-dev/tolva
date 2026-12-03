//! What smells and test cases look like in each language, by language id.

mod defaults;
mod go;
mod java;
mod javascript;
mod python;
mod ruby;
mod rust;
mod types;

pub use types::{Argument, Body, Dynamic, Markers, Smells};

/// The table of the language with the id `language`; none for a language without one.
pub fn table(language: &str) -> Option<&'static Smells> {
    match language {
        "javascript" | "typescript" | "tsx" => Some(&javascript::JAVASCRIPT),
        "python" => Some(&python::PYTHON),
        "go" => Some(&go::GO),
        "rust" => Some(&rust::RUST),
        "java" => Some(&java::JAVA),
        "ruby" => Some(&ruby::RUBY),
        _ => None,
    }
}
