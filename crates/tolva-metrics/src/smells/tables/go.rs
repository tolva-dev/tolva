use super::defaults::{NO_CASE_CALLS, NO_CATCHES};
use super::types::{Argument, Dynamic, Flags, Numbers, Smells, Tests};

/// `testing` cases: `func TestX(t *testing.T)`. Go has no exceptions.
pub const GO: Smells = Smells {
    calls: &["call_expression"],
    arguments: &["argument_list"],
    catches: NO_CATCHES,
    conditions: &["&&", "||"],
    switches: &[
        (
            "expression_switch_statement",
            &["expression_case", "default_case"],
        ),
        ("type_switch_statement", &["type_case", "default_case"]),
        ("select_statement", &["communication_case", "default_case"]),
    ],
    callbacks: &["func_literal"],
    numbers: Numbers {
        kinds: &["int_literal", "float_literal"],
        wrappers: &[
            "unary_expression",
            "parenthesized_expression",
            "expression_list",
            "literal_element",
        ],
        named: &[
            ("const_spec", "value"),
            ("var_spec", "value"),
            ("short_var_declaration", "right"),
            ("assignment_statement", "right"),
            ("keyed_element", "value"),
            ("expression_case", "value"),
            ("array_type", "length"),
        ],
        outside: &[],
    },
    flags: Flags {
        typed: &[("parameter_declaration", "type")],
        defaulted: &[],
        bools: &["bool"],
        keyword_only: &[],
    },
    evals: &[
        Dynamic {
            callee: "exec.Command",
            argument: Argument::Shell,
        },
        Dynamic {
            callee: "exec.CommandContext",
            argument: Argument::Shell,
        },
    ],
    shells: &[],
    imports: &[Dynamic {
        callee: "plugin.Open",
        argument: Argument::First,
    }],
    tests: Tests {
        functions: &["function_declaration"],
        prefix: Some("Test"),
        parameter: Some("*testing.T"),
        skips: &["t.Skip*"],
        sleeps: &["time.Sleep"],
        conditionals: false,
        ..NO_CASE_CALLS
    },
};
