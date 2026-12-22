//! Entry points from the matches of a language's query, kept where the file imports a framework of
//! the pattern's family.

use super::names::{command_name, dashed_flag, first_string, named_flag, unquote};
use super::queries::{Prepared, property, query};
use super::report::Entry;
use super::{clap, routes};
use crate::languages::Compiled;
use crate::tree::text;
use tree_sitter::{Node, QueryCursor, QueryMatch, StreamingIterator};

/// An entry point found by a pattern, before the file's imports decide its framework.
struct Found {
    family: String,
    kind: &'static str,
    name: String,
    line: usize,
}

/// The entry points of the syntax tree of `source`, by line, then kind and name.
pub fn entries(root: Node, source: &[u8], language: &Compiled) -> Vec<Entry> {
    let Some(prepared) = query(language) else {
        return Vec::new();
    };
    let (imports, found) = matches(root, source, prepared);
    let mut entries: Vec<Entry> = found
        .into_iter()
        .filter_map(|each| {
            let framework = framework(prepared, &each.family, &imports)?;
            let single = prepared.rules.single_dash.contains(&framework);
            let name = match each.name.strip_prefix('-') {
                Some(long) if single && long.starts_with('-') => long.to_string(),
                _ => each.name,
            };
            Some(Entry {
                line: each.line,
                kind: each.kind.to_string(),
                name,
                framework: framework.to_string(),
            })
        })
        .collect();
    entries.sort();
    entries.dedup();
    entries
}

fn matches(root: Node, source: &[u8], prepared: &Prepared) -> (Vec<String>, Vec<Found>) {
    let (mut imports, mut found) = (Vec::new(), Vec::new());
    let mut cursor = QueryCursor::new();
    let mut matches = cursor.matches(&prepared.query, root, source);
    while let Some(each) = matches.next() {
        let captures = Captures { each, prepared };
        match captures.get("import") {
            Some(node) => imports.push(unquote(text(node, source)).to_string()),
            None => found.extend(interpret(&captures, source)),
        }
    }
    (imports, found)
}

struct Captures<'m, 't> {
    each: &'m QueryMatch<'m, 't>,
    prepared: &'m Prepared,
}

impl<'t> Captures<'_, 't> {
    fn get(&self, name: &str) -> Option<Node<'t>> {
        let names = self.prepared.query.capture_names();
        self.each
            .captures()
            .iter()
            .find(|capture| names[capture.index as usize] == name)
            .map(|capture| capture.node)
    }

    fn property(&self, key: &str) -> Option<&str> {
        property(&self.prepared.query, self.each.pattern_index, key)
    }
}

fn interpret(captures: &Captures, source: &[u8]) -> Vec<Found> {
    let family = captures.property("family").unwrap_or_default().to_string();
    let found = |kind: &'static str, (name, node): (String, Node)| Found {
        family: family.clone(),
        kind,
        name,
        line: node.start_position().row + 1,
    };
    let one = |kind, entry: Option<(String, Node)>| entry.map(|entry| found(kind, entry));
    let entry = |name: &str, read: fn(Node, &[u8]) -> Option<String>| {
        captures
            .get(name)
            .and_then(|node| read(node, source).map(|value| (value, node)))
    };
    if let Some(path) = captures.get("route.path") {
        let method = captures.property("method");
        return routes::routes(path, &routes::Around::of(captures, method), source)
            .into_iter()
            .map(|name| found("route", (name, path)))
            .collect();
    }
    [
        one("command", entry("command", command_name)),
        one("command", command_of(captures, source)),
        one("command", entry("command.variant", clap::subcommand)),
        one("flag", entry("flags", dashed_flag)),
        one("flag", named_flag_of(captures, source)),
        one("flag", entry("flag.field", clap::flag)),
    ]
    .into_iter()
    .flatten()
    .collect()
}

/// The flag of the first string, a bare name as a long flag.
fn named_flag_of<'t>(captures: &Captures<'_, 't>, source: &[u8]) -> Option<(String, Node<'t>)> {
    let node = captures.get("flag.name")?;
    named_flag(first_string(node)?, source).map(|name| (name, node))
}

/// A decorated function's command: the decorator's name, else the function's.
fn command_of<'t>(captures: &Captures<'_, 't>, source: &[u8]) -> Option<(String, Node<'t>)> {
    let function = captures.get("command.fn")?;
    let named = captures
        .get("command.args")
        .and_then(|args| super::names::decorator_name(args, source));
    let name = named.unwrap_or_else(|| text(function, source).replace('_', "-"));
    Some((name, function))
}

/// The framework of the first module of the family the file imports.
fn framework<'r>(prepared: &'r Prepared, family: &str, imports: &[String]) -> Option<&'r str> {
    let (_, modules) = prepared
        .rules
        .families
        .iter()
        .find(|(name, _)| *name == family)?;
    modules
        .iter()
        .find(|(module, _)| imports.iter().any(|each| imports_module(each, module)))
        .map(|(_, framework)| *framework)
}

/// `import` names `module` or a path inside it (`hono/cors`, `chi/v5`, `clap::Parser`).
fn imports_module(import: &str, module: &str) -> bool {
    import
        .strip_prefix(module)
        .is_some_and(|rest| rest.is_empty() || rest.starts_with(['/', '.', ':', '{']))
}

impl<'m, 't> routes::Around<'m, 't> {
    fn of(captures: &Captures<'m, 't>, method: Option<&'m str>) -> Self {
        routes::Around {
            method: captures.get("route.method"),
            handler: captures.get("route.handler"),
            args: captures.get("route.args"),
            default: method,
        }
    }
}
