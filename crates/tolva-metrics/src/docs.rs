//! Whether a function is exported and whether it is documented, as its language table says.

use crate::language::{Docs, Exports, Role};
use crate::languages::Compiled;
use crate::lines::is_comment;
use crate::tree::{rows, text, traverse};
use std::collections::HashSet;
use tree_sitter::Node;

/// The file-wide facts the checks read: names exported by an export list (`export { a, b }`).
pub struct Exported<'s> {
    names: HashSet<&'s str>,
}

impl<'s> Exported<'s> {
    pub fn of(root: Node, source: &'s [u8], language: &Compiled) -> Self {
        let names = match language.language.docs.exports {
            Exports::Statement { kind, .. } => export_lists(root, kind, source),
            _ => HashSet::new(),
        };
        Self { names }
    }

    /// Whether `function` is part of the public interface; a nested function never is.
    pub fn exports(&self, function: Node, source: &[u8], language: &Compiled) -> bool {
        let docs = &language.language.docs;
        let top = !ancestors(function).any(|each| language.role(each) == Some(Role::Function));
        top && match docs.exports {
            Exports::Statement {
                kind,
                containers,
                modifier,
                hidden,
            } => {
                let shown = !has_modifier(function, modifier, hidden, source)
                    && !name(function, source).starts_with('#');
                shown
                    && self.statement(
                        function,
                        kind,
                        &[docs.wrappers, containers].concat(),
                        source,
                    )
            }
            Exports::Modifier { modifier, word } => {
                has_modifier(function, modifier, &[word], source)
            }
            Exports::Capitalized => name(function, source).starts_with(char::is_uppercase),
            Exports::Unprefixed => !name(function, source).starts_with('_'),
            Exports::Sections { hidden, shown } => {
                section_shows(declaration(function, docs), hidden, shown, source)
            }
        }
    }

    /// Inside an export statement, or declared at the top under a name of an export list,
    /// through `through` kinds.
    fn statement(&self, function: Node, kind: &str, through: &[&str], source: &[u8]) -> bool {
        let chain: Vec<Node> = std::iter::once(function)
            .chain(
                ancestors(function)
                    .take_while(|each| through.contains(&each.kind()) || each.kind() == kind),
            )
            .collect();
        chain.iter().any(|each| each.kind() == kind)
            || top_name(&chain, source).is_some_and(|top| self.names.contains(top))
    }
}

/// The name of the top-level declaration of `chain`, or of its declarator (`const f = …`).
fn top_name<'s>(chain: &[Node], source: &'s [u8]) -> Option<&'s str> {
    let top = chain.iter().position(|each| {
        each.parent()
            .is_some_and(|parent| parent.parent().is_none())
    })?;
    std::iter::once(top)
        .chain(top.checked_sub(1))
        .map(|index| name(chain[index], source))
        .find(|name| !name.is_empty())
}

/// Whether a doc comment precedes the function's declaration, or a docstring opens its body.
pub fn documented(function: Node, source: &[u8], language: &Compiled) -> bool {
    let docs = &language.language.docs;
    if docs.docstring {
        return docstring(function, language);
    }
    let declaration = declaration(function, docs);
    preceding(declaration, docs.skipped).is_some_and(|comment| {
        is_comment(comment, language)
            && adjacent(comment)
            && doc_prefixed(text(comment, source), docs.prefixes)
    })
}

/// The function with the wrappers around it (`export const f = …`).
fn declaration<'t>(function: Node<'t>, docs: &Docs) -> Node<'t> {
    ancestors(function)
        .take_while(|each| docs.wrappers.contains(&each.kind()))
        .last()
        .unwrap_or(function)
}

/// The sibling before `node`, past `skipped` kinds; the parent's when `node` comes first, as
/// a body may start after the comment that documents its first statement.
fn preceding<'t>(node: Node<'t>, skipped: &[&str]) -> Option<Node<'t>> {
    let before = std::iter::successors(node.prev_named_sibling(), Node::prev_named_sibling)
        .find(|each| !skipped.contains(&each.kind()));
    match before {
        Some(sibling) => Some(sibling),
        None if node.prev_named_sibling().is_none() => {
            node.parent().and_then(|p| p.prev_named_sibling())
        }
        None => None,
    }
}

/// Whether the node after `comment` starts on the next row at the latest.
fn adjacent(comment: Node) -> bool {
    comment
        .next_named_sibling()
        .is_some_and(|next| rows(comment).end() + 1 >= next.start_position().row)
}

fn doc_prefixed(comment: &str, prefixes: &[&str]) -> bool {
    prefixes.is_empty() || prefixes.iter().any(|prefix| comment.starts_with(prefix))
}

/// A string as the first statement of the body.
fn docstring(function: Node, language: &Compiled) -> bool {
    function
        .child_by_field_name("body")
        .and_then(|body| body.named_child(0))
        .is_some_and(|first| {
            language.role(first) == Some(Role::DocString) && is_comment(first, language)
        })
}

/// Ruby: the last bare `private`, `protected`, or `public` before the declaration in its body, or
/// the call it is the argument of (`private def …`).
fn section_shows(declaration: Node, hidden: &[&str], shown: &[&str], source: &[u8]) -> bool {
    let words = [hidden, shown].concat();
    let first_word = |node: Node| {
        text(node, source)
            .split(|c: char| !c.is_alphanumeric() && c != '_')
            .next()
            .filter(|word| words.contains(word))
            .map(str::to_string)
    };
    let call = (declaration.kind() == "call")
        .then(|| first_word(declaration))
        .flatten();
    let section = call.or_else(|| {
        std::iter::successors(declaration.prev_named_sibling(), Node::prev_named_sibling)
            .filter(|each| each.kind() == "identifier")
            .find_map(first_word)
    });
    section.is_none_or(|word| !hidden.contains(&word.as_str()))
}

fn has_modifier(function: Node, modifier: &str, words: &[&str], source: &[u8]) -> bool {
    let mut cursor = function.walk();
    function
        .children(&mut cursor)
        .filter(|child| child.kind() == modifier)
        .any(|child| {
            text(child, source)
                .split_whitespace()
                .any(|word| words.contains(&word))
        })
}

fn export_lists<'s>(root: Node, kind: &str, source: &'s [u8]) -> HashSet<&'s str> {
    let mut cursor = root.walk();
    root.named_children(&mut cursor)
        .filter(|each| each.kind() == kind && each.child_by_field_name("source").is_none())
        .flat_map(|statement| traverse(statement, |node| crate::tree::children(*node)))
        .filter(|node| node.kind() == "export_specifier")
        .filter_map(|specifier| specifier.child_by_field_name("name"))
        .map(|name| text(name, source))
        .collect()
}

fn name<'s>(node: Node, source: &'s [u8]) -> &'s str {
    node.child_by_field_name("name")
        .map_or("", |name| text(name, source))
}

fn ancestors(node: Node<'_>) -> impl Iterator<Item = Node<'_>> {
    std::iter::successors(node.parent(), Node::parent)
}
