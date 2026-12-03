//! The CK metrics of classes: WMC and LCOM4 from each file, DIT and NOC across the repository by
//! superclass names.

mod cohesion;
mod declared;

pub use declared::{Declared, declared};

use super::report::ClassMetrics;
use crate::language::Resolver;
use std::collections::HashMap;

/// One declared class with its file and the ecosystem its superclass is looked up in.
pub struct Located<'a> {
    pub path: &'a str,
    pub family: Resolver,
    pub class: &'a Declared,
}

/// The metrics of every class, by path, line, then name.
pub fn metrics(classes: &[Located]) -> Vec<ClassMetrics> {
    let parents = parents(classes);
    let mut found: Vec<ClassMetrics> = classes
        .iter()
        .enumerate()
        .map(|(index, each)| ClassMetrics {
            path: each.path.to_string(),
            name: each.class.name.clone(),
            line: each.class.line,
            superclass: each.class.superclass.clone(),
            methods: each.class.methods,
            wmc: each.class.wmc,
            dit: depth(&parents, classes, index),
            noc: parents
                .iter()
                .filter(|parent| **parent == Some(index))
                .count(),
            lcom4: each.class.lcom,
        })
        .collect();
    found.sort_by(|a, b| (&a.path, a.line, &a.name).cmp(&(&b.path, b.line, &b.name)));
    found
}

/// Each class's superclass among `classes`: in its own file, else the only one by that name in
/// its ecosystem; none outside the repository or where the name is ambiguous.
fn parents(classes: &[Located]) -> Vec<Option<usize>> {
    let mut by_name: HashMap<(Resolver, &str), Vec<usize>> = HashMap::new();
    classes.iter().enumerate().for_each(|(index, each)| {
        by_name
            .entry((each.family, each.class.name.as_str()))
            .or_default()
            .push(index);
    });
    classes
        .iter()
        .enumerate()
        .map(|(index, each)| {
            let named = by_name.get(&(each.family, each.class.superclass.as_deref()?))?;
            let local = named
                .iter()
                .find(|other| classes[**other].path == each.path && **other != index);
            local
                .or_else(|| (named.len() == 1).then(|| &named[0]))
                .filter(|other| **other != index)
                .copied()
        })
        .collect()
}

/// Superclasses above the class: one per class of the repository on the way up, and one for a
/// superclass from outside it. A loop of superclasses stops after every class once.
fn depth(parents: &[Option<usize>], classes: &[Located], index: usize) -> usize {
    let chain: Vec<usize> = std::iter::successors(Some(index), |each| parents[*each])
        .take(classes.len() + 1)
        .collect();
    let top = chain.last().copied().unwrap_or(index);
    let outside = usize::from(classes[top].class.superclass.is_some() && parents[top].is_none());
    chain.len() - 1 + outside
}
