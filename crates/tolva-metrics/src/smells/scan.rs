//! What finding smells reads of a file, and the smells it makes.

use super::report::Smell;
use super::tables::Smells;
use crate::functions::{is_anonymous, name};
use crate::language::Role;
use crate::languages::Compiled;
use tree_sitter::Node;

/// One file: its source, its language, and the language's smell table.
pub struct Scan<'f> {
    pub source: &'f [u8],
    pub language: &'f Compiled,
    pub table: &'static Smells,
}

impl Scan<'_> {
    /// A smell at `node`, in the function enclosing it.
    pub fn smell(
        &self,
        kind: &str,
        node: Node,
        name: Option<String>,
        value: Option<usize>,
    ) -> Smell {
        let function = self.enclosing(node).map(|function| self.name_of(function));
        Smell {
            kind: kind.to_string(),
            line: node.start_position().row + 1,
            function,
            name,
            value,
        }
    }

    /// A smell of the function `function` itself.
    pub fn smell_of(&self, kind: &str, function: Node, name: Option<String>) -> Smell {
        Smell {
            kind: kind.to_string(),
            line: function.start_position().row + 1,
            function: Some(self.name_of(function)),
            name,
            value: None,
        }
    }

    pub fn is_function(&self, node: Node) -> bool {
        self.language.role(node) == Some(Role::Function)
    }

    pub fn name_of(&self, function: Node) -> String {
        name(function, self.source, self.language)
    }

    /// The nearest named function around `node`, else the nearest anonymous one.
    pub fn enclosing<'t>(&self, node: Node<'t>) -> Option<Node<'t>> {
        let functions: Vec<Node> = std::iter::successors(node.parent(), Node::parent)
            .filter(|each| self.is_function(*each))
            .collect();
        functions
            .iter()
            .find(|each| !is_anonymous(**each, self.source, self.language))
            .or(functions.first())
            .copied()
    }

    /// Whether any function encloses `node`.
    pub fn in_function(&self, node: Node) -> bool {
        std::iter::successors(node.parent(), Node::parent).any(|each| self.is_function(each))
    }

    pub fn is_anonymous(&self, function: Node) -> bool {
        is_anonymous(function, self.source, self.language)
    }
}
