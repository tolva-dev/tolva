use super::defaults::NO_CASE_CALLS;
use super::types::{Argument, Body, Catches, Dynamic, Flags, Markers, Numbers, Smells, Tests};
use crate::tree::text;
use tree_sitter::Node;

/// pytest and unittest cases: functions named `test*`.
pub const PYTHON: Smells = Smells {
    calls: &["call"],
    arguments: &["argument_list", "generator_expression"],
    catches: Catches {
        handlers: &[("except_clause", Body::Child("block"))],
        empty: &["pass_statement"],
        throws: &["raise_statement"],
        catch_all,
    },
    conditions: &["and", "or"],
    switches: &[("match_statement", &["case_clause"])],
    callbacks: &["lambda"],
    numbers: Numbers {
        kinds: &["integer", "float"],
        wrappers: &["unary_operator", "parenthesized_expression"],
        named: &[
            ("assignment", "right"),
            ("keyword_argument", "value"),
            ("default_parameter", "value"),
            ("typed_default_parameter", "value"),
            ("pair", "value"),
        ],
        outside: &["decorator", "case_pattern", "type"],
    },
    flags: Flags {
        typed: &[
            ("typed_parameter", "type"),
            ("typed_default_parameter", "type"),
        ],
        defaulted: &[
            ("default_parameter", "value"),
            ("typed_default_parameter", "value"),
        ],
        bools: &["bool"],
        keyword_only: &[
            "keyword_separator",
            "list_splat_pattern",
            "dictionary_splat_pattern",
        ],
    },
    evals: &[
        dynamic("eval", Argument::First),
        dynamic("exec", Argument::First),
        dynamic("os.system", Argument::First),
        dynamic("os.popen", Argument::First),
        dynamic("subprocess.*", Argument::ShellKeyword),
    ],
    shells: &[],
    imports: &[
        dynamic("importlib.import_module", Argument::First),
        dynamic("__import__", Argument::First),
    ],
    tests: Tests {
        functions: &["function_definition"],
        prefix: Some("test"),
        markers: Markers::Decorators,
        helpers: &["*fixture*"],
        skipped_marked: &["*skip*"],
        skips: &["pytest.skip", "self.skipTest"],
        sleeps: &["time.sleep", "sleep", "asyncio.sleep"],
        ..NO_CASE_CALLS
    },
};

/// A bare `except:`, or one that names `Exception` or `BaseException`.
fn catch_all(node: Node, source: &[u8]) -> bool {
    let Some(value) = node.child_by_field_name("value") else {
        return true;
    };
    let caught = match value.kind() {
        "as_pattern" => value.named_child(0).unwrap_or(value),
        _ => value,
    };
    let names = super::defaults::caught_names(caught, source);
    names
        .iter()
        .any(|name| name == "Exception" || name == "BaseException")
        || text(caught, source).ends_with(".Exception")
}

const fn dynamic(callee: &'static str, argument: Argument) -> Dynamic {
    Dynamic { callee, argument }
}
