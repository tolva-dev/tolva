//! LCOM4: how many groups a class's methods fall into, linked where they share a member.

use std::collections::{BTreeSet, HashMap};

/// The connected components among methods, each given as its name with the members it uses; two
/// methods are linked when they share one, which includes one calling the other.
pub fn components(methods: &[BTreeSet<String>]) -> usize {
    let mut parent: Vec<usize> = (0..methods.len()).collect();
    let mut owner: HashMap<&str, usize> = HashMap::new();
    for (method, members) in methods.iter().enumerate() {
        for member in members {
            let first = *owner.entry(member.as_str()).or_insert(method);
            let (a, b) = (root(&parent, first), root(&parent, method));
            parent[a] = b;
        }
    }
    (0..methods.len())
        .filter(|each| root(&parent, *each) == *each)
        .count()
}

fn root(parent: &[usize], node: usize) -> usize {
    std::iter::successors(Some(node), |each| Some(parent[*each]))
        .find(|each| parent[*each] == *each)
        .unwrap_or(node)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn methods(members: &[&[&str]]) -> Vec<BTreeSet<String>> {
        members
            .iter()
            .map(|each| each.iter().map(|name| (*name).to_string()).collect())
            .collect()
    }

    #[test]
    fn counts_groups_of_methods_sharing_members() {
        let cases: [(&[&[&str]], usize); 5] = [
            (&[], 0),
            (&[&["a"]], 1),
            (&[&["a", "x"], &["b", "y"]], 2),
            (&[&["a", "x"], &["b", "x"], &["c"]], 2),
            (&[&["a", "b"], &["b"], &["c", "a"]], 1),
        ];
        for (members, expected) in cases {
            assert_eq!(components(&methods(members)), expected, "{members:?}");
        }
    }
}
