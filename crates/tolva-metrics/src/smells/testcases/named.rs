//! Test cases declared by a function: marked (`#[test]`, `@Test`) or prefixed (`test_`).

use super::found::{Found, Marks, found};
use super::markers::markers;
use crate::smells::calls::matches;
use crate::smells::scan::Scan;
use crate::tree::text;
use tree_sitter::Node;

pub fn function_case(node: Node, scan: &Scan) -> Option<Found> {
    let tests = &scan.table.tests;
    if !node.is_named() || !tests.functions.contains(&node.kind()) {
        return None;
    }
    let marks = markers(node, scan, tests.markers);
    let marked = |patterns: &[&str]| marks.iter().filter(|mark| matches(mark, patterns)).count();
    if !(marked(tests.cases_marked) > 0 || is_prefixed(node, scan)) || marked(tests.helpers) > 0 {
        return None;
    }
    let marks = Marks {
        skipped: marked(tests.skipped_marked) > 0,
        focused: false,
        asserting: marked(tests.asserting_marked),
    };
    Some(found(node, scan.name_of(node), Some(node), &marks, scan))
}

fn is_prefixed(node: Node, scan: &Scan) -> bool {
    let tests = &scan.table.tests;
    let name = node
        .child_by_field_name("name")
        .map_or("", |name| text(name, scan.source));
    let parameters = node
        .child_by_field_name("parameters")
        .map_or("", |each| text(each, scan.source));
    tests.prefix.is_some_and(|prefix| name.starts_with(prefix))
        && tests
            .parameter
            .is_none_or(|parameter| parameters.contains(parameter))
}
