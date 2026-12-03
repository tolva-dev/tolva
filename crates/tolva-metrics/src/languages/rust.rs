use crate::language::{
    Docs, Exports, Import, Imports, Language, PLAIN_NAMING, Resolver, Role, TypeOnly,
};

/// Paths through the crate's own modules in code, which need no `use`.
const QUALIFIED: Import = Import::Qualified {
    roots: &["crate", "self", "super"],
    outside: &["use_declaration", "visibility_modifier"],
};

pub const RUST: Language = Language {
    id: "rust",
    extensions: &["rs"],
    grammar: || tree_sitter_rust::LANGUAGE.into(),
    nodes: &[
        ("function_item", Role::Function),
        ("if_expression", Role::If),
        ("else_clause", Role::Else),
        ("for_expression", Role::Branch),
        ("while_expression", Role::Branch),
        ("loop_expression", Role::Structure),
        ("match_expression", Role::Structure),
        ("match_arm", Role::Decision),
        ("binary_expression", Role::Logical),
        ("closure_expression", Role::Nest),
        ("line_comment", Role::Comment),
        ("block_comment", Role::Comment),
        ("string_literal", Role::String),
        ("raw_string_literal", Role::String),
    ],
    tokens: &[("true", Role::Operand), ("false", Role::Operand)],
    logical_operators: &["&&", "||"],
    requires_body: true,
    naming: PLAIN_NAMING,
    docs: Docs {
        wrappers: &[],
        skipped: &["attribute_item"],
        prefixes: &["///", "/**"],
        docstring: false,
        exports: Exports::Modifier {
            modifier: "visibility_modifier",
            word: "pub",
        },
    },
    imports: Imports {
        nodes: &[
            ("mod_item", Import::Module),
            ("use_declaration", Import::Path(Some("argument"))),
            ("scoped_identifier", QUALIFIED),
            ("scoped_type_identifier", QUALIFIED),
        ],
        package: None,
        resolver: Resolver::Rust,
        type_only: TypeOnly::Never,
        reexport: Some("visibility_modifier"),
    },
    classes: None,
};
