//! clap derive and builder commands and flags; axum, actix-web, and rocket routes.

use super::rules::Rules;

pub static RUST: Rules = Rules {
    query: r#"
(use_declaration argument: (_) @import)
(scoped_identifier path: (identifier) @import)

((enum_variant name: (identifier) @command.variant) (#set! family "cli"))
((field_declaration name: (field_identifier) @flag.field) (#set! family "cli"))
((call_expression
   function: (scoped_identifier path: (identifier) @_type name: (identifier) @_new)
   arguments: (arguments . (string_literal) @command))
 (#eq? @_type "Command")
 (#eq? @_new "new")
 (#set! family "cli"))
((call_expression
   function: (field_expression field: (field_identifier) @_method)
   arguments: (arguments . (string_literal) @flag.name))
 (#eq? @_method "long")
 (#set! family "cli"))

((call_expression
   function: (field_expression field: (field_identifier) @_method)
   arguments: (arguments . (string_literal) @route.path . (_) @route.handler))
 (#eq? @_method "route")
 (#set! family "http"))
((attribute_item (attribute
   (identifier) @route.method
   arguments: (token_tree . (string_literal) @route.path)))
 (#any-of? @route.method "get" "post" "put" "patch" "delete" "head" "options")
 (#set! family "http"))
"#,
    families: &[
        ("cli", &[("clap", "clap")]),
        (
            "http",
            &[
                ("axum", "axum"),
                ("actix_web", "actix-web"),
                ("rocket", "rocket"),
            ],
        ),
    ],
    single_dash: &[],
};
