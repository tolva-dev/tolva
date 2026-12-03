use crate::language::{
    Docs, Exports, Import, Imports, Language, PLAIN_NAMING, Resolver, Role, TypeOnly,
};

pub const GO: Language = Language {
    id: "go",
    extensions: &["go"],
    grammar: || tree_sitter_go::LANGUAGE.into(),
    nodes: &[
        ("function_declaration", Role::Function),
        ("method_declaration", Role::Function),
        ("func_literal", Role::Function),
        ("if_statement", Role::If),
        ("for_statement", Role::Branch),
        ("expression_switch_statement", Role::Structure),
        ("type_switch_statement", Role::Structure),
        ("select_statement", Role::Structure),
        ("expression_case", Role::Decision),
        ("type_case", Role::Decision),
        ("communication_case", Role::Decision),
        ("binary_expression", Role::Logical),
        ("comment", Role::Comment),
        ("interpreted_string_literal", Role::String),
        ("raw_string_literal", Role::String),
    ],
    tokens: &[],
    logical_operators: &["&&", "||"],
    requires_body: true,
    naming: PLAIN_NAMING,
    docs: Docs {
        wrappers: &[],
        skipped: &[],
        prefixes: &[],
        docstring: false,
        exports: Exports::Capitalized,
    },
    imports: Imports {
        nodes: &[("import_spec", Import::Source("path"))],
        package: None,
        resolver: Resolver::Go,
        type_only: TypeOnly::Never,
    },
    classes: None,
};
