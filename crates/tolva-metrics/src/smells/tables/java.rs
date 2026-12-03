use super::defaults::NO_CASE_CALLS;
use super::types::{Argument, Body, Catches, Dynamic, Flags, Markers, Numbers, Smells, Tests};
use tree_sitter::Node;

/// `JUnit` 4 and 5 cases: methods annotated `@Test`.
pub const JAVA: Smells = Smells {
    calls: &["method_invocation", "object_creation_expression"],
    arguments: &["argument_list"],
    catches: Catches {
        handlers: &[("catch_clause", Body::Field("body"))],
        empty: &[],
        throws: &["throw_statement"],
        catch_all,
    },
    conditions: &["&&", "||"],
    switches: &[(
        "switch_expression",
        &["switch_rule", "switch_block_statement_group"],
    )],
    callbacks: &["lambda_expression"],
    numbers: Numbers {
        kinds: &["decimal_integer_literal", "decimal_floating_point_literal"],
        wrappers: &[
            "unary_expression",
            "parenthesized_expression",
            "cast_expression",
        ],
        named: &[
            ("variable_declarator", "value"),
            ("assignment_expression", "right"),
            ("element_value_pair", "value"),
        ],
        outside: &["annotation", "marker_annotation", "switch_label"],
    },
    flags: Flags {
        typed: &[("formal_parameter", "type")],
        defaulted: &[],
        bools: &["boolean", "Boolean"],
        keyword_only: &[],
    },
    evals: &[
        Dynamic {
            callee: "*getRuntime().exec",
            argument: Argument::First,
        },
        Dynamic {
            callee: "newProcessBuilder",
            argument: Argument::Shell,
        },
    ],
    shells: &[],
    imports: &[Dynamic {
        callee: "Class.forName",
        argument: Argument::First,
    }],
    tests: Tests {
        functions: &["method_declaration"],
        markers: Markers::Annotations,
        cases_marked: &[
            "Test",
            "*.Test",
            "ParameterizedTest",
            "RepeatedTest",
            "TestFactory",
            "TestTemplate",
        ],
        skipped_marked: &["Disabled", "Ignore", "*.Disabled", "*.Ignore"],
        sleeps: &["Thread.sleep", "TimeUnit.*.sleep"],
        ..NO_CASE_CALLS
    },
};

/// A handler of `Exception` or `Throwable`.
fn catch_all(node: Node, source: &[u8]) -> bool {
    super::defaults::caught_names(node, source)
        .iter()
        .any(|name| name == "Exception" || name == "Throwable")
}
