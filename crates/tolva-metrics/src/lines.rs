//! Classifying each line of a file as code, comment, or blank.

use crate::language::Role;
use crate::languages::Compiled;
use crate::tree::{children, mark_rows, rows, traverse};
use tree_sitter::Node;

/// Per-row flags: a row is code when any token other than a comment touches it.
pub struct LineMap {
    pub code: Vec<bool>,
    pub comment: Vec<bool>,
    /// The column of the first code token of each row: 0 inside a multi-line token,
    /// `usize::MAX` without code.
    first: Vec<usize>,
}

impl LineMap {
    pub fn of(root: Node, source: &[u8], language: &Compiled) -> Self {
        let count = line_count(source);
        let mut map = Self {
            code: vec![false; count],
            comment: vec![false; count],
            first: vec![usize::MAX; count],
        };
        traverse(root, |node| {
            leaf_kind(*node, language).map_or_else(|| children(*node), |_| Vec::new())
        })
        .filter_map(|node| leaf_kind(node, language).map(|kind| (node, kind)))
        .for_each(|(node, kind)| map.mark(node, kind));
        map
    }

    pub fn lines(&self) -> usize {
        self.code.len()
    }

    pub fn code_lines(&self) -> usize {
        self.code.iter().filter(|code| **code).count()
    }

    pub fn comment_lines(&self) -> usize {
        self.code
            .iter()
            .zip(&self.comment)
            .filter(|(code, comment)| !**code && **comment)
            .count()
    }

    /// Whether a code token is the first code on its row, as lizard attributes a row to the
    /// function of its first token.
    pub fn opens(&self, token: Node) -> bool {
        let start = token.start_position();
        self.first.get(start.row) == Some(&start.column)
    }

    fn mark(&mut self, node: Node, kind: Leaf) {
        match kind {
            Leaf::Code => {
                mark_rows(&mut self.code, rows(node), 0);
                self.mark_first(node);
            }
            Leaf::Comment => mark_rows(&mut self.comment, rows(node), 0),
        }
    }

    fn mark_first(&mut self, token: Node) {
        let start = token.start_position();
        if let Some(first) = self.first.get_mut(start.row) {
            *first = (*first).min(start.column);
        }
        let first = &mut self.first;
        continuation_rows(token).for_each(|row| {
            if let Some(column) = first.get_mut(row) {
                *column = 0;
            }
        });
    }
}

/// What a node counts as when it is not descended into.
#[derive(Clone, Copy)]
pub enum Leaf {
    Code,
    Comment,
}

pub fn leaf_kind(node: Node, language: &Compiled) -> Option<Leaf> {
    if is_comment(node, language) {
        Some(Leaf::Comment)
    } else if node.child_count() == 0 && node.start_byte() < node.end_byte() {
        Some(Leaf::Code)
    } else {
        None
    }
}

/// A comment, or a statement holding only a string where the language reads that as a docstring.
pub fn is_comment(node: Node, language: &Compiled) -> bool {
    match language.role(node) {
        Some(Role::Comment) => true,
        Some(Role::DocString) => {
            node.named_child_count() == 1
                && node
                    .named_child(0)
                    .is_some_and(|child| child.kind().contains("string"))
        }
        _ => false,
    }
}

/// The rows of a multi-line token after its first.
pub fn continuation_rows(token: Node) -> impl Iterator<Item = usize> {
    let rows = rows(token);
    rows.start() + 1..=*rows.end()
}

pub fn line_count(source: &[u8]) -> usize {
    let segments = source.split(|byte| *byte == b'\n').count();
    segments - usize::from(source.is_empty() || source.ends_with(b"\n"))
}
