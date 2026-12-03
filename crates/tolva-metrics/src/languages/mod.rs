//! The supported languages and their compiled role lookups.

mod go;
mod java;
mod javascript;
mod python;
mod ruby;
mod rust;
mod typescript;

use crate::language::{Language, Role};
use std::path::Path;
use std::sync::OnceLock;
use tree_sitter::Node;

/// Every supported language; adding one is adding its table here.
pub static LANGUAGES: [&Language; 8] = [
    &javascript::JAVASCRIPT,
    &typescript::TYPESCRIPT,
    &typescript::TSX,
    &python::PYTHON,
    &go::GO,
    &rust::RUST,
    &java::JAVA,
    &ruby::RUBY,
];

/// A language with its roles indexed by node kind id. The grammar is loaded per use rather than
/// kept, so the table stays `Send + Sync` on WebAssembly, where tree-sitter's `Language` is not.
pub struct Compiled {
    pub language: &'static Language,
    roles: Vec<Option<Role>>,
}

impl Compiled {
    pub fn grammar(&self) -> tree_sitter::Language {
        (self.language.grammar)()
    }

    pub fn role(&self, node: Node) -> Option<Role> {
        self.roles
            .get(usize::from(node.kind_id()))
            .copied()
            .flatten()
    }

    pub fn is_logical_operator(&self, kind: &str) -> bool {
        self.language.logical_operators.contains(&kind)
    }

    /// The syntax tree of `source` in this language.
    pub fn parse(&self, source: &[u8]) -> Option<tree_sitter::Tree> {
        crate::timings::time(crate::timings::Phase::Parse, || {
            let mut parser = tree_sitter::Parser::new();
            parser.set_language(&self.grammar()).ok()?;
            parser.parse(source, None)
        })
    }
}

/// The language of a file, by its extension.
pub fn for_path(path: &Path) -> Option<&'static Compiled> {
    let extension = path.extension()?.to_str()?;
    compiled()
        .iter()
        .find(|each| each.language.extensions.contains(&extension))
}

fn compiled() -> &'static [Compiled] {
    static COMPILED: OnceLock<Vec<Compiled>> = OnceLock::new();
    COMPILED.get_or_init(|| LANGUAGES.iter().map(|language| compile(language)).collect())
}

fn compile(language: &'static Language) -> Compiled {
    let grammar = (language.grammar)();
    let roles = (0..grammar.node_kind_count())
        .map(|id| {
            u16::try_from(id)
                .ok()
                .and_then(|id| role_of(language, &grammar, id))
        })
        .collect();
    Compiled { language, roles }
}

fn role_of(language: &Language, grammar: &tree_sitter::Language, id: u16) -> Option<Role> {
    let kind = grammar.node_kind_for_id(id)?;
    let table = if grammar.node_kind_is_named(id) {
        language.nodes
    } else {
        language.tokens
    };
    table
        .iter()
        .find(|(each, _)| *each == kind)
        .map(|(_, role)| *role)
}
