//! Cyclomatic and cognitive complexity, nesting depth, and lines of code of one function.

mod frame;

use crate::language::Role;
use crate::languages::Compiled;
use crate::lines::{Leaf, LineMap, continuation_rows, leaf_kind};
use crate::tree::{mark_rows, rows};
use frame::{Frame, Position};
use tree_sitter::Node;

/// What one function measures, nested functions excluded.
#[derive(Debug, Default)]
pub struct Measure {
    pub cyclomatic: u32,
    pub cognitive: u32,
    /// The deepest nesting of a conditional, loop, or `switch`.
    pub nesting: u32,
    /// Rows holding code of this function, relative to its first row.
    code_rows: Vec<bool>,
}

impl Measure {
    pub fn of(function: Node, language: &Compiled, map: &LineMap) -> Self {
        let root = Frame {
            node: function,
            nesting: 0,
            position: Position::Normal,
        };
        let mut code_rows = vec![false; rows(function).count()];
        code_rows[0] = true;
        let mut measure = Self {
            cyclomatic: 1,
            cognitive: 0,
            nesting: 0,
            code_rows,
        };
        let first = function.start_position().row;
        // One cursor and one stack for the whole walk, rather than new ones per node.
        let mut cursor = function.walk();
        let mut stack = vec![root];
        while let Some(frame) = stack.pop() {
            frame.push_below(function, language, &mut cursor, &mut stack);
            measure = measure.add(&frame, first, language, map);
        }
        measure
    }

    /// Lines of code: its first row and the rows whose first token is its own; comments, blank
    /// lines, and rows a nested function opens are left out.
    pub fn nloc(&self) -> usize {
        self.code_rows.iter().filter(|code| **code).count()
    }

    fn add(mut self, frame: &Frame, first: usize, language: &Compiled, map: &LineMap) -> Self {
        let (cyclomatic, cognitive) = frame.score(language);
        self.cyclomatic += cyclomatic;
        self.cognitive += cognitive;
        self.nesting = self.nesting.max(frame.depth(language));
        if matches!(leaf_kind(frame.node, language), Some(Leaf::Code)) {
            self.mark_code(frame.node, first, map);
        } else if language.role(frame.node) == Some(Role::Function) {
            let start = frame.node.start_position().row;
            mark_rows(&mut self.code_rows, start..=start, first);
        }
        self
    }

    fn mark_code(&mut self, token: Node, first: usize, map: &LineMap) {
        let start = token.start_position().row;
        if map.opens(token) {
            mark_rows(&mut self.code_rows, start..=start, first);
        }
        continuation_rows(token).for_each(|row| mark_rows(&mut self.code_rows, row..=row, first));
    }
}
