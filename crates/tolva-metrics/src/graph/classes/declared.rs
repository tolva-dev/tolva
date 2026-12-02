//! The classes one file declares, with what can be measured from the file alone: methods, WMC,
//! and LCOM4.

use super::cohesion::components;
use crate::language::Classes;
use crate::report::FunctionMetrics;
use crate::tree::{rows, text, traverse};
use std::collections::BTreeSet;
use tree_sitter::Node;

/// One class as its file declares it.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Declared {
    pub name: String,
    /// One-based.
    pub line: usize,
    /// The simple name of its first superclass, as written.
    pub superclass: Option<String>,
    pub methods: usize,
    pub wmc: u32,
    pub lcom: usize,
}

/// The named classes among `nodes`, measured with the file's `functions`.
pub fn declared(
    nodes: &[Node],
    table: &Classes,
    source: &[u8],
    functions: &[FunctionMetrics],
) -> Vec<Declared> {
    nodes
        .iter()
        .filter(|node| table.kinds.contains(&node.kind()))
        .filter_map(|class| {
            let name = class.child_by_field_name("name")?;
            let methods = inside(*class, table, table.methods);
            Some(Declared {
                name: text(name, source).to_string(),
                line: class.start_position().row + 1,
                superclass: superclass(*class, table.superclass, source),
                methods: methods.len(),
                wmc: methods
                    .iter()
                    .map(|each| complexity(*each, functions))
                    .sum(),
                lcom: components(&uses(*class, &methods, table, source)),
            })
        })
        .collect()
}

/// The nodes of `kinds` in the class body, outside methods and nested classes.
fn inside<'t>(class: Node<'t>, table: &Classes, kinds: &[&str]) -> Vec<Node<'t>> {
    let Some(body) = class.child_by_field_name("body") else {
        return Vec::new();
    };
    let stops =
        |node: &Node| table.methods.contains(&node.kind()) || table.kinds.contains(&node.kind());
    traverse(body, |node| {
        if *node != body && stops(node) {
            Vec::new()
        } else {
            node.named_children(&mut node.walk()).collect()
        }
    })
    .filter(|node| kinds.contains(&node.kind()))
    .collect()
}

/// Each method's name with the members it uses.
fn uses(class: Node, methods: &[Node], table: &Classes, source: &[u8]) -> Vec<BTreeSet<String>> {
    let named = |node: &Node| {
        node.child_by_field_name("name")
            .map(|name| text(name, source))
    };
    let declared: BTreeSet<&str> = methods
        .iter()
        .chain(&inside(class, table, table.fields))
        .filter_map(named)
        .collect();
    methods
        .iter()
        .map(|method| {
            traverse(*method, |node| {
                node.named_children(&mut node.walk()).collect::<Vec<_>>()
            })
            .filter_map(|node| member(node, table, &declared, source))
            .chain(named(method).map(str::to_string))
            .collect()
        })
        .collect()
}

/// The member `node` uses: through the instance, as an instance variable, or by a bare name the
/// class declares.
fn member(node: Node, table: &Classes, declared: &BTreeSet<&str>, source: &[u8]) -> Option<String> {
    let kind = node.kind();
    let accessed = table
        .accesses
        .iter()
        .filter(|(each, _, _)| *each == kind)
        .find_map(|(_, object, field)| {
            let object = node.child_by_field_name(object)?;
            table.selves.contains(&text(object, source)).then_some(())?;
            node.child_by_field_name(field)
                .map(|each| text(each, source))
        });
    let own = table.members.contains(&kind).then(|| text(node, source));
    let bare = (table.bare.contains(&kind) && declared.contains(text(node, source)))
        .then(|| text(node, source));
    accessed.or(own).or(bare).map(str::to_string)
}

/// The cyclomatic complexity the metrics gave the function at the method's lines; 1 without one.
fn complexity(method: Node, functions: &[FunctionMetrics]) -> u32 {
    let lines = rows(method);
    functions
        .iter()
        .find(|each| each.start == lines.start() + 1 && each.end == lines.end() + 1)
        .map_or(1, |each| each.cyclomatic)
}

/// The simple name at the end of the `steps` from the class, generics and qualifiers dropped.
fn superclass(class: Node, steps: &[&str], source: &[u8]) -> Option<String> {
    let found = steps.iter().try_fold(class, |node, step| match *step {
        "*" => node.named_child(0),
        _ => node.child_by_field_name(step).or_else(|| {
            node.named_children(&mut node.walk())
                .find(|each| each.kind() == *step)
        }),
    })?;
    let written = text(found, source);
    let plain = written.split(['<', '(']).next().unwrap_or_default();
    let name = plain.rsplit(['.', ':']).next().unwrap_or_default().trim();
    let identifier = name.chars().all(|c| c.is_alphanumeric() || c == '_');
    (!name.is_empty() && identifier).then(|| name.to_string())
}
