//! Calls: their callee, their arguments, and whether an argument is a literal string.

use super::scan::Scan;
use crate::assertions::{glob, is_plain};
use crate::language::Role;
use crate::tree::{children, descendants, text};
use tree_sitter::Node;

impl Scan<'_> {
    pub fn is_call(&self, node: Node) -> bool {
        node.is_named() && self.table.calls.contains(&node.kind())
    }

    /// The callee of a call: its text before the arguments, without whitespace, `::` read as `.`,
    /// and a macro's `!` dropped.
    pub fn callee(&self, call: Node) -> Option<String> {
        let path: String = self.head(call)?.split_whitespace().collect();
        Some(path.replace("::", ".").trim_end_matches('!').to_string())
    }

    /// The callee up to its first call or template: `it.each` of `it.each([…])('…', …)`.
    pub fn base_callee(&self, call: Node) -> Option<String> {
        let head = self.head(call)?;
        let base = head.split(['(', '`', '[']).next().unwrap_or_default();
        let path: String = base.split_whitespace().collect();
        let path = path.replace("::", ".");
        let path = if base.len() == head.len() {
            path.trim_end_matches('!')
        } else {
            &path
        };
        is_plain(path).then(|| path.to_string())
    }

    /// The first child of a call that holds its arguments.
    pub fn arguments<'t>(&self, call: Node<'t>) -> Option<Node<'t>> {
        call.children(&mut call.walk())
            .find(|child| self.table.arguments.contains(&child.kind()))
    }

    /// The text of a call before its arguments.
    fn head(&self, call: Node) -> Option<&str> {
        let end = self
            .arguments(call)
            .map_or(call.end_byte(), |arguments| arguments.start_byte());
        text(call, self.source).get(..end - call.start_byte())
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
            && descendants(node).all(|each| self.language.role(each) != Some(Role::Interpolation))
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
