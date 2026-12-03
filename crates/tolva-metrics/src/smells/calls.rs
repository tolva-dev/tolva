//! Calls: their callee, their arguments, and whether an argument is a literal string.

use super::Scan;
use crate::assertions::glob;
use crate::language::Role;
use crate::tree::{children, text, traverse};
use tree_sitter::Node;

impl Scan<'_> {
    pub fn is_call(&self, node: Node) -> bool {
        node.is_named() && self.table.calls.contains(&node.kind())
    }

    /// The callee of a call: its text before the arguments, without whitespace, `::` read as `.`,
    /// and a macro's `!` dropped.
    pub fn callee(&self, call: Node) -> Option<String> {
        let end = self
            .arguments(call)
            .map_or(call.end_byte(), |arguments| arguments.start_byte());
        let head = text(call, self.source).get(..end - call.start_byte())?;
        let path: String = head.split_whitespace().collect();
        Some(path.replace("::", ".").trim_end_matches('!').to_string())
    }

    /// The callee up to its first call or template: `it.each` of `it.each([…])('…', …)`.
    pub fn base_callee(&self, call: Node) -> Option<String> {
        let callee = self.callee(call)?;
        let base = callee.split(['(', '`', '[']).next().unwrap_or_default();
        is_plain(base).then(|| base.to_string())
    }

    /// The first child of a call that holds its arguments.
    pub fn arguments<'t>(&self, call: Node<'t>) -> Option<Node<'t>> {
        children(call)
            .into_iter()
            .find(|child| self.table.arguments.contains(&child.kind()))
    }

    /// The arguments of a call, without comments and blocks.
    pub fn argument_nodes<'t>(&self, call: Node<'t>) -> Vec<Node<'t>> {
        self.arguments(call)
            .filter(|arguments| !arguments.kind().contains("block"))
            .map_or_default(|arguments| {
                children(arguments)
                    .into_iter()
                    .filter(|each| {
                        each.is_named() && self.language.role(*each) != Some(Role::Comment)
                    })
                    .collect()
            })
    }

    /// A string literal without interpolations.
    pub fn is_literal(&self, node: Node) -> bool {
        self.language.role(node) == Some(Role::String)
            && traverse(node, |each| children(*each))
                .all(|each| self.language.role(each) != Some(Role::Interpolation))
    }

    /// The text of a literal string without its quotes.
    pub fn literal_text(&self, node: Node) -> String {
        let quotes: &[char] = &['"', '\'', '`'];
        text(node, self.source).trim_matches(quotes).to_string()
    }
}

/// Whether `path` matches one of `patterns`, where `*` stands for any run.
pub fn matches(path: &str, patterns: &[&str]) -> bool {
    patterns.iter().any(|pattern| glob(pattern, path))
}

/// Names joined by `.`, without calls, blocks, or literals.
fn is_plain(path: &str) -> bool {
    !path.is_empty()
        && path.split('.').all(|segment| {
            segment
                .chars()
                .next()
                .is_some_and(|c| c.is_alphabetic() || c == '_')
                && segment.chars().all(|c| c.is_alphanumeric() || c == '_')
        })
}
