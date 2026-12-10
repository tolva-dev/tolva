//! What duplicate detection compares, and the smallest block it reports.

use super::tokens::{Abstraction, Token};

/// The smallest block reported: jscpd's defaults, which `duplicates/block` uses.
#[derive(Clone, Copy, Debug)]
pub struct Options {
    pub min_tokens: usize,
    pub min_lines: usize,
    pub abstraction: Abstraction,
}

impl Default for Options {
    fn default() -> Self {
        Self {
            min_tokens: 50,
            min_lines: 5,
            abstraction: Abstraction::default(),
        }
    }
}

/// One tokenized file.
pub(super) struct Source {
    pub(super) path: String,
    pub(super) language: &'static str,
    pub(super) text: String,
    pub(super) lines: usize,
    pub(super) tokens: Vec<Token>,
    pub(super) hashes: Vec<u64>,
}
