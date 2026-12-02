use crate::language::{Language, PLAIN_NAMING, Role};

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
    tokens: &[],
    logical_operators: &["&&", "||"],
    requires_body: true,
    naming: PLAIN_NAMING,
};
