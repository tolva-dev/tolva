//! The entry-point query of each language, compiled once against its grammar.

use super::tables::{Rules, rules};
use crate::languages::{Compiled, LANGUAGES};
use std::sync::OnceLock;
use tree_sitter::Query;

/// A language's compiled query and the frameworks its patterns belong to.
pub struct Prepared {
    pub query: Query,
    pub rules: &'static Rules,
}

/// The query of `language`; none for a language without entry-point rules.
pub fn query(language: &Compiled) -> Option<&'static Prepared> {
    static QUERIES: OnceLock<Vec<(&'static str, Prepared)>> = OnceLock::new();
    let id = language.language.id;
    QUERIES
        .get_or_init(compile_all)
        .iter()
        .find(|(each, _)| *each == id)
        .map(|(_, compiled)| compiled)
}

fn compile_all() -> Vec<(&'static str, Prepared)> {
    LANGUAGES
        .iter()
        .filter_map(|language| {
            let rules = rules(language.id)?;
            let query = Query::new(&(language.grammar)(), rules.query)
                .unwrap_or_else(|error| panic!("{} entry-point query: {error}", language.id));
            Some((language.id, Prepared { query, rules }))
        })
        .collect()
}

/// The value of `#set! key value` on the pattern.
pub fn property<'q>(query: &'q Query, pattern: usize, key: &str) -> Option<&'q str> {
    query
        .property_settings(pattern)
        .iter()
        .find(|property| &*property.key == key)
        .and_then(|property| property.value.as_deref())
}
