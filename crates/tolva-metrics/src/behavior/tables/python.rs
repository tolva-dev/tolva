//! argparse, click, and typer commands and options; `FastAPI` and Flask routes.

use super::rules::Rules;

pub static PYTHON: Rules = Rules {
    query: r#"
(import_statement name: (dotted_name) @import)
(import_statement name: (aliased_import name: (dotted_name) @import))
(import_from_statement module_name: (dotted_name) @import)

((call
   function: (attribute attribute: (identifier) @_method)
   arguments: (argument_list . (string) @command))
 (#eq? @_method "add_parser")
 (#set! family "cli"))
((decorated_definition
   (decorator (call
     function: (attribute attribute: (identifier) @_method)
     arguments: (argument_list) @command.args))
   definition: (function_definition name: (identifier) @command.fn))
 (#any-of? @_method "command" "group")
 (#set! family "cli"))

((call
   function: (attribute attribute: (identifier) @_method)
   arguments: (argument_list) @flags)
 (#eq? @_method "add_argument")
 (#set! family "cli"))
((decorator (call
   function: (attribute attribute: (identifier) @_method)
   arguments: (argument_list) @flags))
 (#eq? @_method "option")
 (#set! family "cli"))
((call
   function: (attribute object: (identifier) @_module attribute: (identifier) @_method)
   arguments: (argument_list) @flags)
 (#eq? @_module "typer")
 (#eq? @_method "Option")
 (#set! family "cli"))

((decorator (call
   function: (attribute attribute: (identifier) @route.method)
   arguments: (argument_list . (string) @route.path)))
 (#any-of? @route.method "get" "post" "put" "patch" "delete" "options" "head")
 (#set! family "http"))
((decorator (call
   function: (attribute attribute: (identifier) @_method)
   arguments: (argument_list . (string) @route.path) @route.args))
 (#any-of? @_method "route" "api_route")
 (#set! family "http")
 (#set! method "GET"))
"#,
    families: &[
        (
            "cli",
            &[
                ("click", "click"),
                ("typer", "typer"),
                ("argparse", "argparse"),
            ],
        ),
        ("http", &[("fastapi", "fastapi"), ("flask", "flask")]),
    ],
    single_dash: &[],
};
