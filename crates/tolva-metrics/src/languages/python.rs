use crate::language::{
    Classes, Docs, Exports, Import, Imports, Language, PLAIN_NAMING, Resolver, Role, TypeOnly,
};

pub const PYTHON: Language = Language {
    id: "python",
    extensions: &["py", "pyi"],
    grammar: || tree_sitter_python::LANGUAGE.into(),
    nodes: &[
        ("function_definition", Role::Function),
        ("if_statement", Role::If),
        ("elif_clause", Role::ElseIf),
        ("else_clause", Role::Else),
        ("for_statement", Role::Branch),
        ("while_statement", Role::Branch),
        ("except_clause", Role::Branch),
        ("conditional_expression", Role::Branch),
        ("match_statement", Role::Structure),
        ("case_clause", Role::Decision),
        ("for_in_clause", Role::Decision),
        ("if_clause", Role::Decision),
        ("boolean_operator", Role::Logical),
        ("lambda", Role::Nest),
        ("comment", Role::Comment),
        ("expression_statement", Role::DocString),
        ("string", Role::String),
        ("interpolation", Role::Interpolation),
    ],
    tokens: &[],
    logical_operators: &["and", "or"],
    requires_body: false,
    naming: PLAIN_NAMING,
    docs: Docs {
        wrappers: &["decorated_definition"],
        skipped: &[],
        prefixes: &[],
        docstring: true,
        exports: Exports::Unprefixed,
    },
    imports: Imports {
        nodes: &[
            ("import_statement", Import::Path(Some("name"))),
            (
                "import_from_statement",
                Import::From {
                    module: "module_name",
                    names: "name",
                },
            ),
        ],
        package: None,
        resolver: Resolver::Python,
        type_only: TypeOnly::Guard {
            kind: "if_statement",
            name: "TYPE_CHECKING",
        },
        reexport: None,
    },
    classes: Some(CLASSES),
};

const CLASSES: Classes = Classes {
    kinds: &["class_definition"],
    superclass: &["superclasses", "*"],
    methods: &["function_definition"],
    selves: &["self"],
    accesses: &[("attribute", "object", "attribute")],
    members: &[],
    bare: &[],
    fields: &[],
};
