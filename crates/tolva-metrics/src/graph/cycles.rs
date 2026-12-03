//! Dependency cycles: the strongly connected components of the import graph with more than one
//! file, by Kosaraju's two passes.

use super::report::Cycle;
use super::resolved::Resolved;
use std::collections::HashMap;

/// The cycles among `modules` (sorted by path), each with its members sorted; through their
/// runtime imports alone unless `type_only` keeps the imports needed only for type checking.
pub fn cycles(modules: &[Resolved], type_only: bool) -> Vec<Cycle> {
    let index: HashMap<&str, usize> = modules
        .iter()
        .enumerate()
        .map(|(position, each)| (each.path.as_str(), position))
        .collect();
    let forward: Vec<Vec<usize>> = modules
        .iter()
        .map(|each| {
            each.imports
                .iter()
                .filter(|target| type_only || !each.type_only.contains(*target))
                .filter_map(|target| index.get(target.as_str()).copied())
                .collect()
        })
        .collect();
    let mut backward = vec![Vec::new(); modules.len()];
    forward
        .iter()
        .enumerate()
        .for_each(|(from, targets)| targets.iter().for_each(|to| backward[*to].push(from)));
    let order = post_order(&forward);
    let mut component = vec![usize::MAX; modules.len()];
    let groups: Vec<Vec<usize>> = order
        .iter()
        .rev()
        .filter_map(|start| collect(&backward, *start, &mut component))
        .collect();
    let mut found: Vec<Cycle> = groups
        .into_iter()
        .filter(|group| group.len() > 1)
        .map(|group| {
            cycle(
                group
                    .iter()
                    .map(|each| modules[*each].path.clone())
                    .collect(),
            )
        })
        .collect();
    found.sort_by(|a, b| a.members.cmp(&b.members));
    found
}

fn cycle(mut members: Vec<String>) -> Cycle {
    members.sort();
    Cycle {
        id: id(&members),
        size: members.len(),
        members,
    }
}

/// FNV-1a over the members joined by newlines, as 16 hex digits.
fn id(members: &[String]) -> String {
    let hash = members
        .join("\n")
        .bytes()
        .fold(0xcbf2_9ce4_8422_2325_u64, |hash, byte| {
            (hash ^ u64::from(byte)).wrapping_mul(0x0100_0000_01b3)
        });
    format!("{hash:016x}")
}

/// Every node once, each after everything it reaches, with an explicit stack.
fn post_order(graph: &[Vec<usize>]) -> Vec<usize> {
    let mut seen = vec![false; graph.len()];
    let mut order = Vec::with_capacity(graph.len());
    (0..graph.len()).for_each(|start| {
        if seen[start] {
            return;
        }
        seen[start] = true;
        let mut stack = vec![(start, 0)];
        while let Some((node, next)) = stack.pop() {
            match graph[node].get(next) {
                Some(&child) => {
                    stack.push((node, next + 1));
                    if !seen[child] {
                        seen[child] = true;
                        stack.push((child, 0));
                    }
                }
                None => order.push(node),
            }
        }
    });
    order
}

/// The nodes reaching `start` that no earlier component took; none when `start` was taken.
fn collect(backward: &[Vec<usize>], start: usize, component: &mut [usize]) -> Option<Vec<usize>> {
    if component[start] != usize::MAX {
        return None;
    }
    component[start] = start;
    let mut members = Vec::new();
    let mut stack = vec![start];
    while let Some(node) = stack.pop() {
        members.push(node);
        backward[node].iter().for_each(|from| {
            if component[*from] == usize::MAX {
                component[*from] = start;
                stack.push(*from);
            }
        });
    }
    Some(members)
}
