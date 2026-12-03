use super::{Argument, Body, Catches, Dynamic, Flags, Markers, Numbers, Smells, Tests};
use tree_sitter::Node;

/// `RSpec` examples and Minitest's `test_` methods.
pub const RUBY: Smells = Smells {
    calls: &["call"],
    arguments: &["argument_list", "block", "do_block"],
    catches: Catches {
        handlers: &[("rescue", Body::Field("body"))],
        empty: &[],
        throws: &[],
        catch_all,
    },
    conditions: &["&&", "||", "and", "or"],
    switches: &[
        ("case", &["when", "else"]),
        ("case_match", &["in_clause", "else"]),
    ],
    callbacks: &["block", "do_block", "lambda"],
    numbers: Numbers {
        kinds: &["integer", "float"],
        wrappers: &["unary", "parenthesized_statements"],
        named: &[
            ("assignment", "right"),
            ("pair", "value"),
            ("optional_parameter", "value"),
            ("keyword_parameter", "value"),
            ("pattern", ""),
        ],
        outside: &[],
    },
    flags: Flags {
        typed: &[],
        defaulted: &[("optional_parameter", "value")],
        bools: &[],
        keyword_only: &[],
    },
    evals: &[
        dynamic("eval", Argument::First),
        dynamic("instance_eval", Argument::First),
        dynamic("class_eval", Argument::First),
        dynamic("module_eval", Argument::First),
        dynamic("*.instance_eval", Argument::First),
        dynamic("*.class_eval", Argument::First),
        dynamic("*.module_eval", Argument::First),
        dynamic("system", Argument::Single),
        dynamic("exec", Argument::Single),
        dynamic("spawn", Argument::Single),
        dynamic("IO.popen", Argument::First),
        dynamic("Open3.*", Argument::Single),
    ],
    shells: &["subshell"],
    imports: &[
        dynamic("require", Argument::First),
        dynamic("require_relative", Argument::First),
        dynamic("load", Argument::First),
    ],
    tests: Tests {
        cases: &[
            "it",
            "specify",
            "example",
            "scenario",
            "its",
            "xit",
            "xspecify",
            "xexample",
            "xscenario",
            "fit",
            "fspecify",
            "fexample",
            "fscenario",
            "skip",
            "pending",
            "focus",
        ],
        suites: &[
            "describe",
            "context",
            "feature",
            "RSpec.describe",
            "xdescribe",
            "xcontext",
            "fdescribe",
            "fcontext",
        ],
        skipped: &[
            "xit",
            "xspecify",
            "xexample",
            "xscenario",
            "skip",
            "pending",
            "xdescribe",
            "xcontext",
        ],
        focused: &[
            "fit",
            "fspecify",
            "fexample",
            "fscenario",
            "focus",
            "fdescribe",
            "fcontext",
        ],
        blocks: &["do_block", "block"],
        pending_without_block: true,
        functions: &["method"],
        prefix: Some("test_"),
        parameter: None,
        markers: Markers::None,
        cases_marked: &[],
        helpers: &[],
        skipped_marked: &[],
        asserting_marked: &[],
        skips: &["skip", "pending"],
        sleeps: &["sleep", "Kernel.sleep"],
        conditionals: true,
        modules: &[],
    },
};

/// A `rescue Exception`; a bare `rescue` catches `StandardError` only.
fn catch_all(node: Node, source: &[u8]) -> bool {
    node.child_by_field_name("exceptions")
        .is_some_and(|exceptions| {
            super::caught_names(exceptions, source)
                .iter()
                .any(|name| name == "Exception")
        })
}

const fn dynamic(callee: &'static str, argument: Argument) -> Dynamic {
    Dynamic { callee, argument }
}
