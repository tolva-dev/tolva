use crate::language::{
    Classes, Docs, Exports, Import, Imports, Language, Naming, Resolver, Role, TypeOnly,
};

pub const NODES: &[(&str, Role)] = &[
    ("function_declaration", Role::Function),
    ("function_expression", Role::Function),
    ("generator_function_declaration", Role::Function),
    ("generator_function", Role::Function),
    ("arrow_function", Role::Function),
    ("method_definition", Role::Function),
    ("if_statement", Role::If),
    ("else_clause", Role::Else),
    ("for_statement", Role::Branch),
    ("for_in_statement", Role::Branch),
    ("while_statement", Role::Branch),
    ("do_statement", Role::Branch),
    ("catch_clause", Role::Branch),
    ("ternary_expression", Role::Branch),
    ("switch_statement", Role::Structure),
    ("switch_case", Role::Decision),
    ("binary_expression", Role::Logical),
    ("augmented_assignment_expression", Role::Logical),
    ("assignment_pattern", Role::Default),
    ("object_assignment_pattern", Role::Default),
    ("required_parameter", Role::Default),
    ("comment", Role::Comment),
    ("string", Role::String),
    ("template_string", Role::String),
    ("regex", Role::String),
    ("template_literal_type", Role::String),
    ("template_substitution", Role::Interpolation),
    ("template_type", Role::Interpolation),
];

pub const LOGICAL_OPERATORS: &[&str] = &["&&", "||", "??", "&&=", "||=", "??="];

pub const NAMING: Naming = Naming {
    parents: &[
        ("variable_declarator", "name"),
        ("assignment_expression", "left"),
        ("pair", "key"),
        ("field_definition", "property"),
        ("public_field_definition", "name"),
    ],
    qualifiers: &[],
    receiver: None,
};

/// A `/**` comment before the declaration; exported through `export`, unless private.
pub const DOCS: Docs = Docs {
    wrappers: &[
        "variable_declarator",
        "lexical_declaration",
        "variable_declaration",
        "export_statement",
    ],
    skipped: &["decorator"],
    prefixes: &["/**"],
    docstring: false,
    exports: Exports::Statement {
        kind: "export_statement",
        containers: &[
            "class_body",
            "class_declaration",
            "class",
            "abstract_class_declaration",
        ],
        modifier: "accessibility_modifier",
        hidden: &["private", "protected"],
    },
};

/// ES modules, re-exports, `require`, and dynamic `import()`.
pub const IMPORTS: Imports = Imports {
    nodes: &[
        ("import_statement", Import::Source("source")),
        ("export_statement", Import::Source("source")),
        ("call_expression", Import::Call(&["require", "import"])),
    ],
    package: None,
    resolver: Resolver::JavaScript,
    type_only: TypeOnly::Keyword {
        keyword: "type",
        clauses: &["import_clause"],
        lists: &["named_imports", "export_clause"],
    },
    // `export … from` exports what it imports again; the statement's `export` token marks it.
    reexport: Some("export"),
};

pub const JAVASCRIPT: Language = Language {
    id: "javascript",
    extensions: &["js", "jsx", "mjs", "cjs"],
    grammar: || tree_sitter_javascript::LANGUAGE.into(),
    nodes: NODES,
    tokens: &[],
    logical_operators: LOGICAL_OPERATORS,
    requires_body: false,
    naming: NAMING,
    docs: DOCS,
    imports: IMPORTS,
    classes: Some(CLASSES),
};

const CLASSES: Classes = Classes {
    kinds: &["class_declaration", "class"],
    superclass: &["class_heritage", "*"],
    ..TS_CLASSES
};

/// TypeScript's classes, which name their superclass in an `extends` clause.
pub const TS_CLASSES: Classes = Classes {
    kinds: &["class_declaration", "abstract_class_declaration", "class"],
    superclass: &["class_heritage", "extends_clause", "value"],
    methods: &["method_definition"],
    selves: &["this"],
    accesses: &[("member_expression", "object", "property")],
    members: &[],
    bare: &[],
    fields: &[],
};
