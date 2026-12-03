//! How each language writes a signature, by language id.

/// What one language's signatures look like.
pub struct Signatures {
    /// Fields of a function holding its parameters: a list, or a single parameter.
    pub lists: &'static [&'static str],
    /// Parameter kinds that take the remaining arguments, alone or as the parameter's child.
    pub rest: &'static [&'static str],
    /// Parameter kinds callers may leave out; a parameter with a `value` or `right` field is too.
    pub optional: &'static [&'static str],
    /// Kinds in a parameter list that are no parameter (`*` and `/` separators, attributes).
    pub skipped: &'static [&'static str],
    /// The field holding the declared return type.
    pub returns: Option<&'static str>,
    /// (kind, field): declarations whose field names the owner of the functions inside them.
    pub owners: &'static [(&'static str, &'static str)],
    /// A field of the function naming its owner by its first parameter's type (Go's receiver).
    pub receiver: Option<&'static str>,
    /// (child kind, words): the visibility written on a function, the first of the words, or the
    /// whole text when `words` is empty.
    pub visibility: Option<(&'static str, &'static [&'static str])>,
}

/// The table of the language with the id `language`; none for a language without one.
pub fn table(language: &str) -> Option<&'static Signatures> {
    TABLES
        .iter()
        .find(|(ids, _)| ids.contains(&language))
        .map(|(_, table)| *table)
}

/// Each table with the ids of the languages it serves.
const TABLES: &[(&[&str], &Signatures)] = &[
    (&["javascript", "typescript", "tsx"], &JAVASCRIPT),
    (&["python"], &PYTHON),
    (&["go"], &GO),
    (&["rust"], &RUST),
    (&["java"], &JAVA),
    (&["ruby"], &RUBY),
];

const NONE: Signatures = Signatures {
    lists: &["parameters"],
    rest: &[],
    optional: &[],
    skipped: &["comment"],
    returns: None,
    owners: &[],
    receiver: None,
    visibility: None,
};

/// JavaScript and TypeScript: classes and namespaces own methods; `a?: T` and defaults are optional.
const JAVASCRIPT: Signatures = Signatures {
    lists: &["parameters", "parameter"],
    rest: &["rest_pattern"],
    optional: &["optional_parameter", "assignment_pattern"],
    returns: Some("return_type"),
    owners: &[
        ("class_declaration", "name"),
        ("abstract_class_declaration", "name"),
        ("class", "name"),
        ("internal_module", "name"),
    ],
    visibility: Some(("accessibility_modifier", &[])),
    ..NONE
};

const PYTHON: Signatures = Signatures {
    rest: &["list_splat_pattern", "dictionary_splat_pattern"],
    optional: &["default_parameter", "typed_default_parameter"],
    skipped: &["comment", "keyword_separator", "positional_separator"],
    returns: Some("return_type"),
    owners: &[("class_definition", "name")],
    ..NONE
};

const GO: Signatures = Signatures {
    rest: &["variadic_parameter_declaration"],
    returns: Some("result"),
    receiver: Some("receiver"),
    ..NONE
};

const RUST: Signatures = Signatures {
    rest: &["variadic_parameter"],
    skipped: &["line_comment", "block_comment", "attribute_item"],
    returns: Some("return_type"),
    owners: &[
        ("impl_item", "type"),
        ("trait_item", "name"),
        ("mod_item", "name"),
    ],
    visibility: Some(("visibility_modifier", &[])),
    ..NONE
};

const JAVA: Signatures = Signatures {
    rest: &["spread_parameter"],
    skipped: &["line_comment", "block_comment", "receiver_parameter"],
    returns: Some("type"),
    owners: &[
        ("class_declaration", "name"),
        ("interface_declaration", "name"),
        ("enum_declaration", "name"),
        ("record_declaration", "name"),
    ],
    visibility: Some(("modifiers", &["public", "protected", "private"])),
    ..NONE
};

const RUBY: Signatures = Signatures {
    rest: &[
        "splat_parameter",
        "hash_splat_parameter",
        "forward_parameter",
    ],
    optional: &["optional_parameter", "block_parameter"],
    owners: &[("class", "name"), ("module", "name")],
    ..NONE
};
