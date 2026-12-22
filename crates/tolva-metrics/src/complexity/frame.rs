//! One node of a function as the complexity walk visits it, and what it scores.

use crate::language::Role;
use crate::languages::Compiled;
use crate::lines::{Leaf, leaf_kind};
use tree_sitter::{Node, TreeCursor};

/// Where a node sits relative to the conditional above it.
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Position {
    Normal,
    /// An `if` in the `else` position of another: a flat increment, no extra nesting.
    ElseIf,
    /// The plain `else` branch of a conditional without an `else` node of its own.
    PlainElse,
}

#[derive(Clone, Copy)]
pub struct Frame<'t> {
    pub node: Node<'t>,
    pub nesting: u32,
    pub position: Position,
}

impl<'t> Frame<'t> {
    /// Pushes the frames of this node's children, moving the caller's `cursor` over them.
    pub fn push_below(
        &self,
        function: Node<'t>,
        language: &Compiled,
        cursor: &mut TreeCursor<'t>,
        stack: &mut Vec<Frame<'t>>,
    ) {
        let role = language.role(self.node);
        let stop = self.node.child_count() == 0
            || (role == Some(Role::Function) && self.node != function)
            || matches!(leaf_kind(self.node, language), Some(Leaf::Comment));
        if stop {
            return;
        }
        let nesting = self.nesting + u32::from(self.nests(role));
        // The `if` an `else` clause holds alone is in `else` position.
        let wrapped = match role {
            Some(Role::Else) => wrapped_if(self.node, language).map(|child| child.id()),
            _ => None,
        };
        cursor.reset(self.node);
        let mut more = cursor.goto_first_child();
        while more {
            let child = cursor.node();
            // So is a conditional's `alternative` field.
            let in_else = match role {
                Some(Role::If) => cursor.field_name() == Some("alternative"),
                _ => wrapped == Some(child.id()),
            };
            let position = if in_else {
                else_position(language.role(child))
            } else {
                Position::Normal
            };
            stack.push(Frame {
                node: child,
                nesting,
                position,
            });
            more = cursor.goto_next_sibling();
        }
    }

    fn nests(&self, role: Option<Role>) -> bool {
        match role {
            Some(Role::If) => self.position != Position::ElseIf,
            Some(Role::Branch | Role::Structure | Role::Nest) => true,
            _ => false,
        }
    }

    /// An `else` of a conditional, unless it reads `else if`; the `else` of a loop, `try`, or
    /// `case` is free.
    fn counts_else(&self, language: &Compiled) -> bool {
        let of_conditional = self
            .node
            .parent()
            .is_some_and(|parent| matches!(language.role(parent), Some(Role::If | Role::ElseIf)));
        of_conditional && wrapped_if(self.node, language).is_none()
    }

    /// How deep a conditional, loop, or `switch` sits, counting itself; 0 for other nodes. An
    /// `else if` sits as deep as its `if`.
    pub fn depth(&self, language: &Compiled) -> u32 {
        let role = language.role(self.node);
        match role {
            Some(Role::If | Role::Branch | Role::Structure) => {
                self.nesting + u32::from(self.nests(role))
            }
            _ => 0,
        }
    }

    /// The (cyclomatic, cognitive) increments of this node alone.
    pub fn score(&self, language: &Compiled) -> (u32, u32) {
        let structural = 1 + self.nesting;
        let (cyclomatic, cognitive) = match language.role(self.node) {
            Some(Role::If) if self.position == Position::ElseIf => (1, 1),
            Some(Role::If | Role::Branch) => (1, structural),
            Some(Role::Structure) => (0, structural),
            Some(Role::Decision) => (1, 0),
            Some(Role::ElseIf) => (1, 1),
            Some(Role::Else) => (0, u32::from(self.counts_else(language))),
            Some(Role::Logical) => logical_score(self.node, language),
            Some(Role::Default) => (u32::from(has_default(self.node)), 0),
            _ => (0, 0),
        };
        (
            cyclomatic,
            cognitive + u32::from(self.position == Position::PlainElse),
        )
    }
}

/// The position of a node in `else` position, by its role.
fn else_position(role: Option<Role>) -> Position {
    match role {
        Some(Role::If) => Position::ElseIf,
        Some(Role::Else | Role::ElseIf) => Position::Normal,
        _ => Position::PlainElse,
    }
}

/// The `if` an `else` clause holds as its only statement: together they read `else if`.
fn wrapped_if<'t>(node: Node<'t>, language: &Compiled) -> Option<Node<'t>> {
    let mut cursor = node.walk();
    let mut named = node
        .named_children(&mut cursor)
        .filter(|child| language.role(*child) != Some(Role::Comment));
    match (named.next(), named.next()) {
        (Some(only), None) if language.role(only) == Some(Role::If) => Some(only),
        _ => None,
    }
}

fn has_default(node: Node) -> bool {
    ["value", "right"]
        .iter()
        .any(|field| node.child_by_field_name(field).is_some())
}

/// A logical operator is a decision; for cognitive complexity a run of the same operator counts once.
fn logical_score(node: Node, language: &Compiled) -> (u32, u32) {
    match logical_operator(node, language) {
        Some(operator) => {
            let continues = node
                .parent()
                .and_then(|parent| logical_operator(parent, language))
                .is_some_and(|parent| parent == operator);
            (1, u32::from(!continues))
        }
        None => (0, 0),
    }
}

fn logical_operator<'t>(node: Node<'t>, language: &Compiled) -> Option<&'t str> {
    if language.role(node) != Some(Role::Logical) {
        return None;
    }
    let operator = node.child_by_field_name("operator")?.kind();
    language.is_logical_operator(operator).then_some(operator)
}
