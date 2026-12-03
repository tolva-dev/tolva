//! Finding the functions of a file and measuring each one.

use crate::complexity::Measure;
use crate::docs::{Exported, documented};
use crate::halstead::halstead;
use crate::language::Role;
use crate::languages::Compiled;
use crate::lines::LineMap;
use crate::report::{FunctionMetrics, round};
use crate::tree::{descendants, rows, text};
use tree_sitter::Node;

const ANONYMOUS: &str = "(anonymous)";

/// Every function in the tree, nested ones included, in no particular order.
pub fn functions(
    root: Node,
    source: &[u8],
    language: &Compiled,
    map: &LineMap,
) -> Vec<FunctionMetrics> {
    let file = File {
        source,
        language,
        map,
        exported: Exported::of(root, source, language),
    };
    descendants(root)
        .filter(|node| is_function(*node, language))
        .map(|node| file.metrics(node))
        .collect()
}

/// What measuring a function reads of its file.
struct File<'f> {
    source: &'f [u8],
    language: &'f Compiled,
    map: &'f LineMap,
    exported: Exported<'f>,
}

impl File<'_> {
    fn metrics(&self, node: Node) -> FunctionMetrics {
        let (source, language) = (self.source, self.language);
        let measure = Measure::of(node, language, self.map);
        let lines = rows(node);
        let halstead = halstead(node, source, language);
        let nloc = measure.nloc();
        FunctionMetrics {
            name: name(node, source, language),
            start: lines.start() + 1,
            end: lines.end() + 1,
            length: lines.count(),
            nloc,
            params: parameters(node, language),
            cyclomatic: measure.cyclomatic,
            cognitive: measure.cognitive,
            nesting: measure.nesting,
            maintainability: maintainability(halstead.volume, measure.cyclomatic, nloc),
            halstead,
            exported: self.exported.exports(node, source, language),
            documented: documented(node, source, language),
        }
    }
}

/// The maintainability index normalized to 0–100 (the SEI formula as Visual Studio scales it):
/// `max(0, (171 − 5.2 ln V − 0.23 G − 16.2 ln L) × 100 / 171)`, with Halstead volume `V`,
/// cyclomatic complexity `G`, and lines of code `L`; `ln` of a value under 1 counts as 0.
fn maintainability(volume: f64, cyclomatic: u32, nloc: usize) -> f64 {
    let ln = |value: f64| value.max(1.0).ln();
    #[allow(clippy::cast_precision_loss)]
    let lines = nloc as f64;
    let raw = 171.0 - 5.2 * ln(volume) - 0.23 * f64::from(cyclomatic) - 16.2 * ln(lines);
    round((raw * 100.0 / 171.0).clamp(0.0, 100.0))
}

fn is_function(node: Node, language: &Compiled) -> bool {
    language.role(node) == Some(Role::Function)
        && (!language.language.requires_body || node.child_by_field_name("body").is_some())
}

pub(crate) fn name(node: Node, source: &[u8], language: &Compiled) -> String {
    let naming = &language.language.naming;
    let base = base_name(node, source, language);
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

/// Whether [`name`] reads `(anonymous)`, without building it: a receiver or qualifier adds a
/// separator the placeholder lacks.
pub(crate) fn is_anonymous(node: Node, source: &[u8], language: &Compiled) -> bool {
    let naming = &language.language.naming;
    base_name(node, source, language) == ANONYMOUS
        && naming
            .receiver
            .is_none_or(|field| field_text(node, field, source).is_none())
        && enclosing(node, naming.qualifiers)
            .is_none_or(|owner| field_text(owner, "name", source).is_none())
}

/// The function's own name, or the name its parent gives it (`const f = () => …`).
fn base_name<'s>(node: Node, source: &'s [u8], language: &Compiled) -> &'s str {
    let parents = language.language.naming.parents;
    field_text(node, "name", source)
        .or_else(|| {
            let parent = node.parent().filter(|_| !parents.is_empty())?;
            parents.iter().find_map(|(kind, field)| {
                Some(parent)
                    .filter(|parent| parent.kind() == *kind)
                    .and_then(|parent| parent.child_by_field_name(field))
                    .filter(|name| !name.kind().contains("string"))
                    .map(|name| text(name, source))
            })
        })
        .unwrap_or(ANONYMOUS)
}

fn field_text<'s>(node: Node, field: &str, source: &'s [u8]) -> Option<&'s str> {
    node.child_by_field_name(field)
        .map(|child| text(child, source))
}

fn enclosing<'t>(node: Node<'t>, kinds: &[&str]) -> Option<Node<'t>> {
    if kinds.is_empty() {
        return None;
    }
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
