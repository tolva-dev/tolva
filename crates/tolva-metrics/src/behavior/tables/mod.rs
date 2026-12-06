//! What entry points look like in each language: one tree-sitter query, and the modules a file
//! imports to declare them with each family of frameworks.
//!
//! Patterns name their family with `#set! family "cli"` or `"http"`, and an HTTP method routes
//! default to with `#set! method "GET"`. A file's entries of a family count only when it imports
//! one of the family's modules (`@import`), the first imported naming the framework. Captures:
//!
//! - `@command`: a string whose first word is a command (`'serve [port]'`, `Use: "init"`)
//! - `@command.args` and `@command.fn`: the first string or `name=` of a decorator's arguments,
//!   else the function's name with `_` as `-`
//! - `@command.variant`: a variant of an enum deriving clap's `Subcommand`, in kebab case
//! - `@flags`: strings listing flags (`'-f, --force <v>'`, `'-f', '--force'`); the long one wins
//! - `@flag.name`: the first string, a flag as written or a bare name (`force` is `--force`, or
//!   `-force` in a framework of `single_dash`, as Go's `flag` writes it)
//! - `@flag.field`: a field of a struct deriving clap's `Parser` or `Args` with `long` or `short`
//! - `@route.path` with `@route.method`, `@route.handler` (calls named after methods), or
//!   `@route.args` (`methods=[…]`); Go's `"GET /path"` names its own method

mod go;
mod javascript;
mod python;
mod rust;

/// One language's query and frameworks.
pub struct Rules {
    pub query: &'static str,
    /// Per family, the modules (`commander`, `github.com/spf13/cobra`) and the framework each is.
    pub families: &'static [(&'static str, &'static [(&'static str, &'static str)])],
    /// Frameworks whose long flags take one dash (Go's `flag`: `-name`).
    pub single_dash: &'static [&'static str],
}

/// The rules of the language with the id `language`; none for a language without them.
pub fn rules(language: &str) -> Option<&'static Rules> {
    let all: [(&str, &'static Rules); 6] = [
        ("javascript", &javascript::JAVASCRIPT),
        ("typescript", &javascript::JAVASCRIPT),
        ("tsx", &javascript::JAVASCRIPT),
        ("python", &python::PYTHON),
        ("go", &go::GO),
        ("rust", &rust::RUST),
    ];
    all.into_iter()
        .find(|(id, _)| *id == language)
        .map(|(_, rules)| rules)
}
