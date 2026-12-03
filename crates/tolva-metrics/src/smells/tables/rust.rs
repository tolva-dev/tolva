use super::defaults::{NO_CASE_CALLS, NO_CATCHES};
use super::types::{Flags, Markers, Numbers, Smells, Tests};

/// `#[test]` functions. Rust has neither exceptions nor `eval`.
pub const RUST: Smells = Smells {
    calls: &["call_expression", "macro_invocation"],
    arguments: &["arguments", "token_tree"],
    catches: NO_CATCHES,
    conditions: &["&&", "||"],
    switches: &[("match_expression", &["match_arm"])],
    callbacks: &["closure_expression"],
    numbers: Numbers {
        kinds: &["integer_literal", "float_literal"],
        wrappers: &[
            "unary_expression",
            "parenthesized_expression",
            "type_cast_expression",
        ],
        named: &[
            ("const_item", "value"),
            ("static_item", "value"),
            ("let_declaration", "value"),
            ("field_initializer", "value"),
            ("assignment_expression", "right"),
            ("enum_variant", "value"),
            ("array_type", "length"),
            ("array_expression", "length"),
        ],
        outside: &["attribute_item", "match_pattern", "range_pattern"],
    },
    flags: Flags {
        typed: &[("parameter", "type")],
        defaulted: &[],
        bools: &["bool"],
        keyword_only: &[],
    },
    evals: &[],
    shells: &[],
    imports: &[],
    tests: Tests {
        functions: &["function_item"],
        markers: Markers::Attributes,
        cases_marked: &["test", "*.test", "rstest", "test_case"],
        skipped_marked: &["ignore"],
        asserting_marked: &["should_panic"],
        sleeps: &[
            "thread.sleep",
            "std.thread.sleep",
            "tokio.time.sleep",
            "sleep",
        ],
        modules: &["mod_item"],
        ..NO_CASE_CALLS
    },
};
