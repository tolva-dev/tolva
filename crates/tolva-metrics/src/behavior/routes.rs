//! HTTP routes: the path of a pattern and the methods around it.

use super::names::{is_string, keyword, string_value};
use crate::tree::{children, text, traverse};
use tree_sitter::Node;

const METHODS: [&str; 9] = [
    "GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS", "CONNECT", "TRACE",
];
const ANY: &str = "ANY";

/// What a pattern captured around a route's path.
pub struct Around<'m, 't> {
    /// The method as a name (`get`, `HandleFunc`) or a string (`"GET"`).
    pub method: Option<Node<'t>>,
    /// An expression calling functions named after methods (`get(list).post(create)`).
    pub handler: Option<Node<'t>>,
    /// Arguments with `methods=[…]`.
    pub args: Option<Node<'t>>,
    /// The method when nothing names one (`#set! method`).
    pub default: Option<&'m str>,
}

/// `METHOD /path` for each method of the route; none when the path is not one (`*`, a URL).
pub fn routes(path: Node, around: &Around, source: &[u8]) -> Vec<String> {
    let Some(written) = string_value(path, source) else {
        return Vec::new();
    };
    let (own, path) = match written.split_once(' ') {
        Some((method, rest)) if METHODS.contains(&method) => {
            (Some(method.to_string()), rest.trim())
        }
        _ => (None, written.as_str()),
    };
    if !path.starts_with('/') {
        return Vec::new();
    }
    let methods = own.map_or_else(|| methods(around, source), |method| vec![method]);
    methods
        .into_iter()
        .map(|method| format!("{method} {path}"))
        .collect()
}

fn methods(around: &Around, source: &[u8]) -> Vec<String> {
    let named = around
        .method
        .map(|node| vec![normalize(text(node, source))]);
    let called = around.handler.map(|node| called(node, source));
    let listed = around.args.map(|node| listed(node, source));
    [named, called, listed]
        .into_iter()
        .flatten()
        .find(|methods| !methods.is_empty())
        .unwrap_or_else(|| vec![around.default.unwrap_or(ANY).to_string()])
}

/// An HTTP method as written (`get`, `"POST"`, `HandleFunc`), upper case; `ANY` for the rest.
fn normalize(written: &str) -> String {
    let upper = super::names::unquote(written).to_uppercase();
    if METHODS.contains(&upper.as_str()) {
        upper
    } else {
        ANY.to_string()
    }
}

/// The methods of the calls in a handler named after one: `get(h)`, `web::post()`, `.put(h)`.
fn called(handler: Node, source: &[u8]) -> Vec<String> {
    let mut calls: Vec<Node> = traverse(handler, |node| children(*node))
        .filter(|node| node.kind() == "call_expression")
        .collect();
    calls.sort_by_key(Node::start_byte);
    let mut methods: Vec<String> = calls
        .into_iter()
        .filter_map(|call| callee_name(call, source))
        .filter(|name| METHODS.contains(&name.to_uppercase().as_str()) || name == "any")
        .map(|name| normalize(&name))
        .collect();
    methods.dedup();
    methods
}

fn callee_name(call: Node, source: &[u8]) -> Option<String> {
    let function = call.child_by_field_name("function")?;
    let name = match function.kind() {
        "identifier" => Some(function),
        "scoped_identifier" => function.child_by_field_name("name"),
        "field_expression" => function.child_by_field_name("field"),
        _ => None,
    }?;
    Some(text(name, source).to_string())
}

/// The strings of `methods=[…]`.
fn listed(args: Node, source: &[u8]) -> Vec<String> {
    keyword(args, "methods", source).map_or_default(|value| {
        traverse(value, |node| children(*node))
            .filter(|node| is_string(*node))
            .filter_map(|node| string_value(node, source))
            .map(|method| normalize(&method))
            .collect()
    })
}
