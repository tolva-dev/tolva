//! commander and yargs commands and options; express, fastify, hono, and koa routes.

use super::rules::Rules;

pub static JAVASCRIPT: Rules = Rules {
    query: r#"
(import_statement source: (string) @import)
((call_expression
   function: (identifier) @_require
   arguments: (arguments . (string) @import))
 (#eq? @_require "require"))

((call_expression
   function: (member_expression property: (property_identifier) @_method)
   arguments: (arguments . (string) @command))
 (#eq? @_method "command")
 (#set! family "cli"))
((new_expression
   constructor: [(identifier) @_class (member_expression property: (property_identifier) @_class)]
   arguments: (arguments . (string) @command))
 (#eq? @_class "Command")
 (#set! family "cli"))

((call_expression
   function: (member_expression property: (property_identifier) @_method)
   arguments: (arguments . (string) @flag.name))
 (#any-of? @_method "option" "requiredOption")
 (#set! family "cli"))
((new_expression
   constructor: [(identifier) @_class (member_expression property: (property_identifier) @_class)]
   arguments: (arguments . (string) @flags))
 (#eq? @_class "Option")
 (#set! family "cli"))

((call_expression
   function: (member_expression property: (property_identifier) @route.method)
   arguments: (arguments . (string) @route.path . (_)))
 (#any-of? @route.method "get" "post" "put" "patch" "delete" "options" "head" "all")
 (#set! family "http"))
"#,
    families: &[
        (
            "cli",
            &[
                ("commander", "commander"),
                ("@commander-js/extra-typings", "commander"),
                ("yargs", "yargs"),
            ],
        ),
        (
            "http",
            &[
                ("express", "express"),
                ("fastify", "fastify"),
                ("hono", "hono"),
                ("@koa/router", "koa"),
                ("koa-router", "koa"),
            ],
        ),
    ],
    single_dash: &[],
};
