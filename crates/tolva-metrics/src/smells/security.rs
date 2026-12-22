//! Security-sensitive patterns: code, shell commands, and modules built at run time.

use super::calls::matches;
use super::report::Smell;
use super::scan::Scan;
use super::tables::{Argument, Dynamic};
use crate::tree::text;
use tree_sitter::Node;

const SHELLS: &[&str] = &[
    "sh",
    "bash",
    "zsh",
    "/bin/sh",
    "/bin/bash",
    "cmd",
    "cmd.exe",
    "powershell",
    "pwsh",
];

pub fn smells(nodes: &[Node], scan: &Scan) -> Vec<Smell> {
    let calls = nodes
        .iter()
        .filter(|node| scan.is_call(**node))
        .filter_map(|node| call_smell(*node, scan));
    let shells = nodes
        .iter()
        .filter(|node| scan.table.shells.contains(&node.kind()) && !scan.is_literal(**node))
        .map(|node| {
            scan.smell(
                "dynamic-eval",
                *node,
                Some(text(*node, scan.source).to_string()),
                None,
            )
        });
    calls.chain(shells).collect()
}

fn call_smell(call: Node, scan: &Scan) -> Option<Smell> {
    // No callee matches empty tables, so skip reading one.
    if scan.table.evals.is_empty() && scan.table.imports.is_empty() {
        return None;
    }
    let callee = scan.callee(call)?;
    let kind = [
        ("dynamic-eval", scan.table.evals),
        ("dynamic-import", scan.table.imports),
    ]
    .into_iter()
    .find(|(_, table)| is_dynamic(call, &callee, table, scan))?
    .0;
    Some(scan.smell(kind, call, Some(callee), None))
}

fn is_dynamic(call: Node, callee: &str, table: &[Dynamic], scan: &Scan) -> bool {
    table
        .iter()
        .filter(|each| matches(callee, &[each.callee]))
        .any(|each| dynamic_arguments(&scan.argument_nodes(call), each.argument, scan))
}

fn dynamic_arguments(arguments: &[Node], argument: Argument, scan: &Scan) -> bool {
    let dynamic = |node: &Node| !scan.is_literal(*node) && !is_keyword(*node);
    match argument {
        Argument::First => arguments.first().is_some_and(dynamic),
        Argument::Last => arguments.last().is_some_and(dynamic),
        Argument::Single => arguments.len() == 1 && arguments.first().is_some_and(dynamic),
        Argument::Shell => arguments
            .iter()
            .position(|node| {
                scan.is_literal(*node) && SHELLS.contains(&scan.literal_text(*node).as_str())
            })
            .is_some_and(|shell| arguments[shell + 1..].iter().any(dynamic)),
        Argument::ShellKeyword => {
            arguments.first().is_some_and(dynamic)
                && arguments.iter().any(|node| {
                    text(*node, scan.source)
                        .split_whitespace()
                        .collect::<String>()
                        == "shell=True"
                })
        }
    }
}

/// A keyword argument or block, which names no code itself.
fn is_keyword(node: Node) -> bool {
    node.kind().contains("keyword") || node.kind() == "pair" || node.kind().contains("block")
}
