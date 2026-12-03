use super::{Argument, Body, Catches, Dynamic, Flags, Markers, Numbers, Smells, Tests};

/// JavaScript, TypeScript, and TSX: Jest, Vitest, Mocha, and `node:test` cases.
pub const JAVASCRIPT: Smells = Smells {
    calls: &["call_expression", "new_expression"],
    arguments: &["arguments", "template_string"],
    catches: Catches {
        handlers: &[("catch_clause", Body::Field("body"))],
        empty: &[],
        throws: &["throw_statement"],
        catch_all: |_, _| false,
    },
    conditions: &["&&", "||"],
    switches: &[("switch_statement", &["switch_case", "switch_default"])],
    callbacks: &["arrow_function", "function_expression", "function"],
    numbers: Numbers {
        kinds: &["number"],
        wrappers: &["unary_expression", "parenthesized_expression"],
        named: &[
            ("variable_declarator", "value"),
            ("assignment_expression", "right"),
            ("pair", "value"),
            ("assignment_pattern", "right"),
            ("required_parameter", "value"),
            ("optional_parameter", "value"),
            ("public_field_definition", "value"),
            ("field_definition", "value"),
            ("enum_assignment", "value"),
            ("switch_case", "value"),
        ],
        outside: &["literal_type", "decorator", "type_annotation"],
    },
    flags: Flags {
        typed: &[
            ("required_parameter", "type"),
            ("optional_parameter", "type"),
        ],
        defaulted: &[
            ("assignment_pattern", "right"),
            ("required_parameter", "value"),
            ("optional_parameter", "value"),
        ],
        bools: &["boolean"],
        keyword_only: &[],
    },
    evals: &[
        dynamic("eval", Argument::First),
        dynamic("newFunction", Argument::Last),
        dynamic("Function", Argument::Last),
        dynamic("child_process.exec", Argument::First),
        dynamic("child_process.execSync", Argument::First),
        dynamic("execSync", Argument::First),
        dynamic("vm.runIn*", Argument::First),
    ],
    shells: &[],
    imports: &[
        dynamic("require", Argument::First),
        dynamic("import", Argument::First),
    ],
    tests: Tests {
        cases: &["it", "test", "it.*", "test.*", "xit", "xtest", "fit"],
        suites: &[
            "describe",
            "describe.*",
            "context",
            "suite",
            "suite.*",
            "xdescribe",
            "fdescribe",
        ],
        skipped: &["xit", "xtest", "xdescribe", "*.skip", "*.skip.*", "*.todo"],
        focused: &["fit", "fdescribe", "*.only", "*.only.*"],
        blocks: &["arrow_function", "function_expression", "function"],
        pending_without_block: false,
        functions: &[],
        prefix: None,
        parameter: None,
        markers: Markers::None,
        cases_marked: &[],
        helpers: &[],
        skipped_marked: &[],
        asserting_marked: &[],
        skips: &["this.skip", "ctx.skip", "context.skip"],
        sleeps: &["setTimeout", "sleep", "*.sleep", "*.waitForTimeout"],
        conditionals: true,
        modules: &[],
    },
};

const fn dynamic(callee: &'static str, argument: Argument) -> Dynamic {
    Dynamic { callee, argument }
}
