//! Halstead's software science measures of one function, from its operator and operand tokens.

use crate::language::Role;
use crate::languages::Compiled;
use crate::lines::is_comment;
use crate::report::{Halstead, round};
use crate::tree::{descendants_until, text};
use std::collections::HashSet;
use tree_sitter::Node;

/// Closing tokens that end what their opening token already counted.
const CLOSING: &[&str] = &[")", "]", "}", "end"];

/// The Halstead measures of `function`, nested functions excluded.
pub fn halstead(function: Node, source: &[u8], language: &Compiled) -> Halstead {
    let mut counts = Counts::default();
    descendants_until(function, |node| stops(*node, function, language))
        .filter_map(|node| classify(node, language).map(|kind| (kind, text(node, source))))
        .for_each(|(kind, token)| counts.add(kind, token));
    counts.measures()
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Kind {
    Operator,
    Operand,
}

#[derive(Default)]
struct Counts<'s> {
    operators: HashSet<&'s str>,
    operands: HashSet<&'s str>,
    total_operators: usize,
    total_operands: usize,
}

impl<'s> Counts<'s> {
    fn add(&mut self, kind: Kind, token: &'s str) {
        if kind == Kind::Operator {
            self.operators.insert(token);
            self.total_operators += 1;
        } else {
            self.operands.insert(token);
            self.total_operands += 1;
        }
    }

    fn measures(&self) -> Halstead {
        let (n1, n2) = (self.operators.len(), self.operands.len());
        let (vocabulary, length) = (n1 + n2, self.total_operators + self.total_operands);
        let volume = to_f64(length) * to_f64(vocabulary.max(1)).log2();
        let difficulty = if n2 == 0 {
            0.0
        } else {
            to_f64(n1) / 2.0 * to_f64(self.total_operands) / to_f64(n2)
        };
        Halstead {
            distinct_operators: n1,
            distinct_operands: n2,
            operators: self.total_operators,
            operands: self.total_operands,
            vocabulary,
            length,
            volume: round(volume),
            difficulty: round(difficulty),
            effort: round(difficulty * volume),
        }
    }
}

/// The children to visit: none below comments, strings, and nested functions.
/// Not descended into: comments, strings, tokens the table classifies, and nested functions.
fn stops(node: Node, function: Node, language: &Compiled) -> bool {
    let role = language.role(node);
    is_comment(node, language)
        || matches!(role, Some(Role::String | Role::Operand | Role::Operator))
        || (role == Some(Role::Function) && node != function)
}

/// A string literal and a named leaf are operands, other leaves operators, unless the table says
/// otherwise; closing tokens, comments, and empty (missing) nodes are neither.
fn classify(node: Node, language: &Compiled) -> Option<Kind> {
    let role = language.role(node);
    if is_comment(node, language) || node.start_byte() == node.end_byte() {
        return None;
    }
    match role {
        Some(Role::String | Role::Operand) => Some(Kind::Operand),
        Some(Role::Operator) => Some(Kind::Operator),
        _ if node.child_count() > 0 => None,
        _ if node.is_named() => Some(Kind::Operand),
        _ if CLOSING.contains(&node.kind()) => None,
        _ => Some(Kind::Operator),
    }
}

#[allow(clippy::cast_precision_loss)]
fn to_f64(count: usize) -> f64 {
    count as f64
}
