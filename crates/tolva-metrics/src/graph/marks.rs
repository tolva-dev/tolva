//! Whether an import is needed only for type checking, as the language table says.

use crate::language::TypeOnly;
use crate::tree::text;
use tree_sitter::Node;

/// Whether the import `node` exists for type checking alone.
pub fn type_only(node: Node, rule: TypeOnly, source: &[u8]) -> bool {
    match rule {
        TypeOnly::Never => false,
        TypeOnly::Keyword {
            keyword,
            clauses,
            lists,
        } => marked(node, keyword) || all_marked(&bindings(node, clauses, lists), keyword),
        TypeOnly::Guard { kind, name } => std::iter::successors(node.parent(), Node::parent)
            .filter(|each| each.kind() == kind)
            .any(|each| guards(each, node, name, source)),
    }
}

/// The names an import binds: the items of its lists, and the other children of its clauses.
fn bindings<'t>(node: Node<'t>, clauses: &[&str], lists: &[&str]) -> Vec<Node<'t>> {
    named(node)
        .into_iter()
        .flat_map(|child| match child.kind() {
            kind if lists.contains(&kind) => named(child),
            kind if clauses.contains(&kind) => named(child)
                .into_iter()
                .flat_map(|inner| {
                    if lists.contains(&inner.kind()) {
                        named(inner)
                    } else {
                        vec![inner]
                    }
                })
                .collect(),
            _ => Vec::new(),
        })
        .collect()
}

fn all_marked(bindings: &[Node], keyword: &str) -> bool {
    !bindings.is_empty() && bindings.iter().all(|each| marked(*each, keyword))
}

/// Whether `node` has the anonymous token `keyword` as a child.
fn marked(node: Node, keyword: &str) -> bool {
    node.children(&mut node.walk())
        .any(|child| !child.is_named() && child.kind() == keyword)
}

/// Whether the conditional `guard` tests `name` and holds `node` in its consequence.
fn guards(guard: Node, node: Node, name: &str, source: &[u8]) -> bool {
    let tests = guard
        .child_by_field_name("condition")
        .is_some_and(|condition| {
            let condition = text(condition, source);
            condition == name || condition.ends_with(&format!(".{name}"))
        });
    tests
        && guard
            .child_by_field_name("consequence")
            .is_some_and(|body| body.byte_range().contains(&node.start_byte()))
}

fn named(node: Node) -> Vec<Node> {
    node.named_children(&mut node.walk())
        .filter(|child| child.kind() != "comment")
        .collect()
}

#[cfg(test)]
mod tests {
    use super::type_only;
    use crate::languages::for_path;
    use crate::tree::{children, text, traverse};

    /// Each import node's text and mark, by text.
    fn marks(path: &str, source: &str) -> Vec<(String, bool)> {
        let language = for_path(std::path::Path::new(path)).expect("a supported language");
        let tree = language.parse(source.as_bytes()).expect("parsable");
        let imports = &language.language.imports;
        let mut marks: Vec<(String, bool)> = traverse(tree.root_node(), |node| children(*node))
            .filter(|node| imports.nodes.iter().any(|(kind, _)| *kind == node.kind()))
            .map(|node| {
                let marked = type_only(node, imports.type_only, source.as_bytes());
                (text(node, source.as_bytes()).to_string(), marked)
            })
            .collect();
        marks.sort();
        marks
    }

    #[test]
    fn marks_typescript_imports_that_bind_only_types() {
        let cases = [
            ("import type { A } from './a';", true),
            ("import type * as A from './a';", true),
            ("import { type A, type B } from './a';", true),
            ("export type { A } from './a';", true),
            ("export { type A } from './a';", true),
            ("import { type A, b } from './a';", false),
            ("import A, { type B } from './a';", false),
            ("import './a';", false),
            ("export * from './a';", false),
        ];
        for (source, expected) in cases {
            assert_eq!(marks("x.ts", source), [(source.to_string(), expected)]);
        }
    }

    #[test]
    fn marks_python_imports_under_type_checking() {
        let source = "from typing import TYPE_CHECKING\nif TYPE_CHECKING:\n    import a\nelse:\n    import b\nif typing.TYPE_CHECKING:\n    from c import d\nif DEBUG:\n    import e\n";
        let expected = [
            ("from c import d", true),
            ("from typing import TYPE_CHECKING", false),
            ("import a", true),
            ("import b", false),
            ("import e", false),
        ];
        assert_eq!(
            marks("x.py", source),
            expected.map(|(spec, marked)| (spec.to_string(), marked))
        );
    }
}
