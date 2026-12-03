//! Tables for languages without exceptions or test case calls, and shared helpers.

use super::types::{Catches, Markers, Tests};
use crate::tree::{children, text, traverse};
use tree_sitter::Node;

/// No exception handling.
pub const NO_CATCHES: Catches = Catches {
    handlers: &[],
    empty: &[],
    throws: &[],
    catch_all: |_, _| false,
};

/// No tests declared by calls.
pub const NO_CASE_CALLS: Tests = Tests {
    cases: &[],
    suites: &[],
    skipped: &[],
    focused: &[],
    blocks: &[],
    pending_without_block: false,
    functions: &[],
    prefix: None,
    parameter: None,
    markers: Markers::None,
    cases_marked: &[],
    helpers: &[],
    skipped_marked: &[],
    asserting_marked: &[],
    skips: &[],
    sleeps: &[],
    conditionals: true,
    modules: &[],
};

/// The names a handler's caught types are written with, as identifiers or constants.
pub fn caught_names(node: Node, source: &[u8]) -> Vec<String> {
    traverse(node, |each| children(*each))
        .filter(|each| matches!(each.kind(), "identifier" | "type_identifier" | "constant"))
        .map(|each| text(each, source).to_string())
        .collect()
}
