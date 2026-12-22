//! Test cases: calls with a block (`it('…', () => …)`) or marked or prefixed functions, each with
//! its assertions, skips, focus, sleeps, and conditionals.

mod declared;
mod found;
mod markers;
mod named;

pub use found::Found;

use super::scan::Scan;
use super::tables::Markers;
use std::ops::Range;
use tree_sitter::Node;

/// The test cases among `nodes`, every node of a file as `tree::all` gives them.
pub fn cases(nodes: &[Node], scan: &Scan) -> Vec<Found> {
    let mut found: Vec<Found> = nodes
        .iter()
        .filter_map(|node| {
            declared::call_case(*node, scan).or_else(|| named::function_case(*node, scan))
        })
        .collect();
    found.sort_by(|a, b| {
        (a.test.start, a.test.end, &a.test.name).cmp(&(b.test.start, b.test.end, &b.test.name))
    });
    found
}

/// The bytes of modules marked `#[cfg(test)]`.
pub fn modules(nodes: &[Node], scan: &Scan) -> Vec<Range<usize>> {
    // Most languages have no such modules; skip reading the nodes for them.
    if scan.table.tests.modules.is_empty() {
        return Vec::new();
    }
    nodes
        .iter()
        .copied()
        .filter(|node| node.is_named() && scan.table.tests.modules.contains(&node.kind()))
        .filter(|node| {
            markers::markers(*node, scan, Markers::Attributes)
                .iter()
                .any(|each| each == "cfg(test)")
        })
        .map(|node| node.byte_range())
        .collect()
}
