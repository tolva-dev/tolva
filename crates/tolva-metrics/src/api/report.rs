//! The JSON report of `tolva-metrics api`: the signatures of every file, with its own schema.

use serde::{Deserialize, Serialize};

/// The version of the API report's schema; bumped on any incompatible change.
pub const API_SCHEMA_VERSION: u32 = 1;

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct ApiReport {
    pub schema: u32,
    /// By path; files without a signature or a re-export are left out.
    pub files: Vec<ApiFile>,
    /// Files of a supported language the engine could not read or parse without errors, sorted:
    /// their signatures are unknown, so they are not compared. Left out when none.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub unmeasured: Vec<String>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct ApiFile {
    /// Relative to the root, with `/` separators.
    pub path: String,
    pub language: String,
    /// By line, then name.
    pub signatures: Vec<Signature>,
    /// The files of the repository it exports again (`pub use`, `export … from`, imports of a
    /// Python `__init__.py`), sorted; left out when none.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub reexports: Vec<String>,
    /// The names it exports again (`export { a } from`, `pub use a::B`, `pub mod a;`, an
    /// `__init__.py`'s `from … import`), `*` for a glob, by line; left out when none.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub reexported: Vec<Reexported>,
}

/// One name a file exports again from another module.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Reexported {
    /// The name importers see (the alias of `b as c`), or `*` for a glob.
    pub name: String,
    /// One-based, of the statement.
    pub line: usize,
}

/// One named function or method outside other functions, exported or not.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Signature {
    /// Qualified by the declarations around it (`Cart.add`, `Cart::add` reads as `Cart.add`).
    pub name: String,
    /// `function`, or `method` inside a class, impl, trait, module, or with a receiver.
    pub kind: String,
    /// One-based.
    pub line: usize,
    /// Part of the file's public interface, as the documentation metrics mark it.
    pub exported: bool,
    /// The declared visibility (`pub(crate)`, `private`); left out when none is written.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub visibility: String,
    pub params: Vec<Param>,
    /// The declared return type as written; left out when none is.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub returns: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Param {
    /// The parameter's name or pattern as written, without `...`, `*`, `**`, or `&`.
    pub name: String,
    /// The type annotation as written; left out when none is.
    #[serde(default, rename = "type", skip_serializing_if = "Option::is_none")]
    pub type_text: Option<String>,
    /// Has a default value or is marked optional (`a?: T`), so callers may leave it out.
    pub optional: bool,
    /// Takes the remaining arguments (`...rest`, `*args`, `**kwargs`, `...T`).
    pub rest: bool,
}
