//! The assertions of each language's test frameworks, by language id.

/// What one language's assertions look like.
pub struct Assertions {
    /// Node kinds that assert on their own (`assert x`).
    pub statements: &'static [&'static str],
    /// Node kinds of calls (and macro invocations) whose callee is matched.
    pub calls: &'static [&'static str],
    /// Kinds of the first child after the callee: argument lists, blocks, type arguments.
    pub arguments: &'static [&'static str],
    /// Callee paths, segments joined by `.` (`::` reads as `.`); `*` stands for any run.
    pub patterns: &'static [&'static str],
}

/// The table of the language with the id `language`; none for a language without one.
pub fn table(language: &str) -> Option<&'static Assertions> {
    match language {
        "javascript" | "typescript" | "tsx" => Some(&JAVASCRIPT),
        "python" => Some(&PYTHON),
        "go" => Some(&GO),
        "rust" => Some(&RUST),
        "java" => Some(&JAVA),
        "ruby" => Some(&RUBY),
        _ => None,
    }
}

/// Jest, Vitest, Chai, `node:assert`, sinon, and the `t` of AVA, tap, and `node:test`.
const JAVASCRIPT: Assertions = Assertions {
    statements: &[],
    calls: &["call_expression"],
    arguments: &["arguments", "template_string", "type_arguments"],
    patterns: &[
        "expect",
        "expectTypeOf",
        "assert",
        "assert.*",
        "*.assert.*",
        "*.should.*",
        "t.is",
        "t.not",
        "t.true",
        "t.false",
        "t.truthy",
        "t.falsy",
        "t.ok",
        "t.equal",
        "t.deepEqual",
        "t.same",
        "t.match",
        "t.throws",
    ],
};

/// `assert`, unittest's `self.assert*`, mock's `assert_called*`, and pytest's `raises`.
const PYTHON: Assertions = Assertions {
    statements: &["assert_statement"],
    calls: &["call"],
    arguments: &["argument_list", "generator_expression"],
    patterns: &[
        "assert*",
        "*.assert*",
        "self.fail",
        "pytest.raises",
        "pytest.warns",
        "pytest.fail",
    ],
};

/// `testing.T` and `testing.B` failures, testify, and Gomega.
const GO: Assertions = Assertions {
    statements: &[],
    calls: &["call_expression"],
    arguments: &["argument_list", "type_arguments"],
    patterns: &[
        "t.Error*",
        "t.Fatal*",
        "t.Fail*",
        "b.Error*",
        "b.Fatal*",
        "b.Fail*",
        "assert.*",
        "require.*",
        "Expect",
        "Ω",
        "g.Expect",
    ],
};

/// The `assert` macros of the standard library, `pretty_assertions`, and proptest.
const RUST: Assertions = Assertions {
    statements: &[],
    calls: &["macro_invocation"],
    arguments: &["token_tree"],
    patterns: &[
        "assert",
        "assert_*",
        "debug_assert*",
        "prop_assert*",
        "*.assert*",
    ],
};

/// `assert`, `JUnit`, `AssertJ`, Hamcrest, and Mockito's `verify`.
const JAVA: Assertions = Assertions {
    statements: &["assert_statement"],
    calls: &["method_invocation"],
    arguments: &["argument_list"],
    patterns: &[
        "assert*",
        "*.assert*",
        "fail",
        "*.fail",
        "verify",
        "*.verify",
    ],
};

/// `RSpec`'s `expect` and `should`, and Minitest's `assert`, `refute`, `must`, and `wont`.
const RUBY: Assertions = Assertions {
    statements: &[],
    calls: &["call"],
    arguments: &["argument_list", "block", "do_block"],
    patterns: &[
        "expect",
        "is_expected.*",
        "*.should",
        "*.should_not",
        "assert*",
        "refute*",
        "*.must_*",
        "*.wont_*",
    ],
};
