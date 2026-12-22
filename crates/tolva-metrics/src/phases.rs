//! The phases of a run one at a time, over a file parsed once, for the benchmarks in `benches/`:
//! not part of the engine's interface.

use crate::duplicates::Abstraction;
use crate::languages::{self, Compiled};
use crate::lines::LineMap;
use std::path::Path;

/// One file and its syntax tree.
pub struct Parsed {
    path: String,
    source: Vec<u8>,
    language: &'static Compiled,
    tree: tree_sitter::Tree,
}

/// Parses `source` as the language its `path` extension names.
pub fn parse(path: &str, source: Vec<u8>) -> Option<Parsed> {
    let language = languages::for_path(Path::new(path))?;
    let tree = language.parse(&source)?;
    Some(Parsed {
        path: path.to_string(),
        source,
        language,
        tree,
    })
}

impl Parsed {
    /// Classifies every line; the number of code lines.
    pub fn lines(&self) -> usize {
        self.map().code_lines()
    }

    /// Measures every function; how many there are.
    pub fn functions(&self) -> usize {
        let map = self.map();
        let root = self.tree.root_node();
        let nodes = crate::tree::all(root).into_iter();
        crate::sorted_functions(root, nodes, &self.source, self.language, &map).len()
    }

    /// Finds the smells and test cases; how many there are.
    pub fn smells(&self) -> usize {
        let root = self.tree.root_node();
        let nodes = crate::tree::all(root);
        let found = crate::smells::find(root, &nodes, &self.source, self.language);
        found.smells.len() + found.tests.len()
    }

    /// Counts the assertions.
    pub fn assertions(&self) -> usize {
        let id = self.language.language.id;
        let nodes = crate::tree::all(self.tree.root_node()).into_iter();
        crate::assertions::count(nodes, &self.source, id)
    }

    /// Tokenizes for duplicate detection; the number of tokens.
    pub fn tokens(&self) -> usize {
        let root = self.tree.root_node();
        crate::duplicates::tokens_of(root, &self.source, self.language, Abstraction::default())
    }

    /// Reads the imports, as the graph does (which measures the functions too); how many.
    pub fn imports(&self) -> usize {
        let root = self.tree.root_node();
        crate::graph::imports_of(&self.path, self.language, root, &self.source)
    }

    fn map(&self) -> LineMap {
        LineMap::of(self.tree.root_node(), &self.source, self.language)
    }
}
