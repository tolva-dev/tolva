use super::javascript::{DOCS, IMPORTS, LOGICAL_OPERATORS, NAMING, NODES, TS_CLASSES};
use crate::language::Language;

pub const TYPESCRIPT: Language = Language {
    id: "typescript",
    extensions: &["ts", "mts", "cts"],
    grammar: || tree_sitter_typescript::LANGUAGE_TYPESCRIPT.into(),
    ..TSX
};

pub const TSX: Language = Language {
    id: "tsx",
    extensions: &["tsx"],
    grammar: || tree_sitter_typescript::LANGUAGE_TSX.into(),
    nodes: NODES,
    tokens: &[],
    logical_operators: LOGICAL_OPERATORS,
    requires_body: false,
    naming: NAMING,
    docs: DOCS,
    imports: IMPORTS,
    classes: Some(TS_CLASSES),
};
