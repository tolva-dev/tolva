//! cobra, pflag, and flag commands and flags; net/http, chi, gin, and echo routes.

use super::rules::Rules;

pub static GO: Rules = Rules {
    query: r#"
(import_spec path: (_) @import)

((composite_literal
   type: (qualified_type package: (package_identifier) @_package name: (type_identifier) @_type)
   body: (literal_value
     (keyed_element
       key: (literal_element (identifier) @_key)
       value: (literal_element (interpreted_string_literal) @command))))
 (#eq? @_package "cobra")
 (#eq? @_type "Command")
 (#eq? @_key "Use")
 (#set! family "cli"))
((call_expression
   function: (selector_expression operand: (identifier) @_package field: (field_identifier) @_method)
   arguments: (argument_list . (interpreted_string_literal) @command))
 (#any-of? @_package "flag" "pflag")
 (#eq? @_method "NewFlagSet")
 (#set! family "cli"))

((call_expression
   function: (selector_expression
     operand: (call_expression function: (selector_expression field: (field_identifier) @_set))
     field: (field_identifier) @_method)
   arguments: (argument_list) @flag.name)
 (#any-of? @_set "Flags" "PersistentFlags" "LocalFlags")
 (#match? @_method "^(Bool|U?[Ii]nt|Float|String|Duration|Count|IP|Bytes|Func|BoolFunc|TextVar|Var)")
 (#set! family "cli"))
((call_expression
   function: (selector_expression operand: (identifier) @_package field: (field_identifier) @_method)
   arguments: (argument_list) @flag.name)
 (#any-of? @_package "flag" "pflag")
 (#match? @_method "^(Bool|U?[Ii]nt|Float|String|Duration|Count|IP|Bytes|Func|BoolFunc|TextVar|Var)")
 (#set! family "cli"))

((call_expression
   function: (selector_expression field: (field_identifier) @route.method)
   arguments: (argument_list . (interpreted_string_literal) @route.path . (_)))
 (#match? @route.method "^(Handle|HandleFunc|Get|Post|Put|Patch|Delete|Head|Options|GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS|Any)$")
 (#set! family "http"))
((call_expression
   function: (selector_expression field: (field_identifier) @_method)
   arguments: (argument_list
     . (interpreted_string_literal) @route.method
     . (interpreted_string_literal) @route.path
     . (_)))
 (#any-of? @_method "Method" "MethodFunc")
 (#set! family "http"))
"#,
    families: &[
        (
            "cli",
            &[
                ("github.com/spf13/cobra", "cobra"),
                ("github.com/spf13/pflag", "pflag"),
                ("flag", "flag"),
            ],
        ),
        (
            "http",
            &[
                ("github.com/go-chi/chi", "chi"),
                ("github.com/gin-gonic/gin", "gin"),
                ("github.com/labstack/echo", "echo"),
                ("net/http", "net/http"),
            ],
        ),
    ],
    single_dash: &["flag"],
};
