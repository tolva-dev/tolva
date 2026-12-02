use crate::language::{Docs, Exports, Import, Imports, Language, Naming, Resolver, Role};

pub const JAVA: Language = Language {
    id: "java",
    extensions: &["java"],
    grammar: || tree_sitter_java::LANGUAGE.into(),
    nodes: &[
        ("method_declaration", Role::Function),
        ("constructor_declaration", Role::Function),
        ("compact_constructor_declaration", Role::Function),
        ("if_statement", Role::If),
        ("for_statement", Role::Branch),
        ("enhanced_for_statement", Role::Branch),
        ("while_statement", Role::Branch),
        ("do_statement", Role::Branch),
        ("catch_clause", Role::Branch),
        ("ternary_expression", Role::Branch),
        ("switch_expression", Role::Structure),
        ("binary_expression", Role::Logical),
        ("lambda_expression", Role::Nest),
        ("line_comment", Role::Comment),
        ("block_comment", Role::Comment),
        ("string_literal", Role::String),
        ("string_interpolation", Role::Interpolation),
    ],
    tokens: &[("case", Role::Decision)],
    logical_operators: &["&&", "||"],
    requires_body: true,
    naming: Naming {
        parents: &[],
        qualifiers: &[
            "class_declaration",
            "interface_declaration",
            "enum_declaration",
            "record_declaration",
        ],
        receiver: None,
    },
    docs: Docs {
        wrappers: &[],
        skipped: &[],
        prefixes: &["/**"],
        docstring: false,
        exports: Exports::Modifier {
            modifier: "modifiers",
            word: "public",
        },
    },
    imports: Imports {
        nodes: &[("import_declaration", Import::Path(None))],
        package: Some("package_declaration"),
        resolver: Resolver::Java,
    },
};
