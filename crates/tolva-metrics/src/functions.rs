//! Finding the functions of a file and measuring each one.

use crate::complexity::Measure;
use crate::language::Role;
use crate::languages::Compiled;
use crate::lines::LineMap;
use crate::report::FunctionMetrics;
use crate::tree::{children, rows, text, traverse};
use tree_sitter::Node;

const ANONYMOUS: &str = "(anonymous)";

/// Every function in the tree, nested ones included, in no particular order.
pub fn functions(
    root: Node,
    source: &[u8],
    language: &Compiled,
    map: &LineMap,
) -> Vec<FunctionMetrics> {
    traverse(root, |node| children(*node))
        .filter(|node| is_function(*node, language))
        .map(|node| metrics(node, source, language, map))
        .collect()
}

fn is_function(node: Node, language: &Compiled) -> bool {
    language.role(node) == Some(Role::Function)
        && (!language.language.requires_body || node.child_by_field_name("body").is_some())
}

fn metrics(node: Node, source: &[u8], language: &Compiled, map: &LineMap) -> FunctionMetrics {
    let measure = Measure::of(node, language, map);
    let lines = rows(node);
    FunctionMetrics {
        name: name(node, source, language),
        start: lines.start() + 1,
        end: lines.end() + 1,
        length: lines.count(),
        nloc: measure.nloc(),
        params: parameters(node, language),
        cyclomatic: measure.cyclomatic,
        cognitive: measure.cognitive,
    }
}

fn name(node: Node, source: &[u8], language: &Compiled) -> String {
    let naming = &language.language.naming;
    let base = field_text(node, "name", source)
        .or_else(|| {
            naming.parents.iter().find_map(|(kind, field)| {
                node.parent()
                    .filter(|parent| parent.kind() == *kind)
                    .and_then(|parent| parent.child_by_field_name(field))
                    .filter(|name| !name.kind().contains("string"))
                    .map(|name| text(name, source))
            })
        })
        .unwrap_or(ANONYMOUS);
    let receiver = naming
        .receiver
        .and_then(|field| field_text(node, field, source));
    let qualifier =
        enclosing(node, naming.qualifiers).and_then(|owner| field_text(owner, "name", source));
    match (receiver, qualifier) {
        (Some(receiver), _) => format!("{receiver}.{base}"),
        (None, Some(qualifier)) => format!("{qualifier}::{base}"),
        (None, None) => base.to_string(),
    }
}

fn field_text<'s>(node: Node, field: &str, source: &'s [u8]) -> Option<&'s str> {
    node.child_by_field_name(field)
        .map(|child| text(child, source))
}

fn enclosing<'t>(node: Node<'t>, kinds: &[&str]) -> Option<Node<'t>> {
    std::iter::successors(node.parent(), Node::parent).find(|each| kinds.contains(&each.kind()))
}

/// Declared parameters; a declaration of several names (`a, b int`) counts each name.
fn parameters(node: Node, language: &Compiled) -> usize {
    if node.child_by_field_name("parameter").is_some() {
        return 1;
    }
    node.child_by_field_name("parameters").map_or(0, |list| {
        list.named_children(&mut list.walk())
            .filter(|child| language.role(*child) != Some(Role::Comment))
            .map(|child| {
                child
                    .children_by_field_name("name", &mut child.walk())
                    .count()
                    .max(1)
            })
            .sum()
    })
}
