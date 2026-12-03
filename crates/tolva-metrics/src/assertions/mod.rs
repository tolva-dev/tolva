//! Assertions: the statements and calls of test frameworks that check a result, counted per file.
//!
//! A call counts when its callee is a plain path (names joined by `.` or `::`, without calls,
//! blocks, or literals) that matches one of its language's patterns, so `expect(a).toBe(b)` counts
//! once, for `expect`, and not again for `toBe`.

mod tables;

use crate::tree::{descendants, text};
use tables::{Assertions, table};
use tree_sitter::Node;

/// The assertions in the syntax tree of `source`, in the language with the id `language`.
pub fn count(root: Node, source: &[u8], language: &str) -> usize {
    let Some(table) = table(language) else {
        return 0;
    };
    descendants(root)
        .filter(|node| is_assertion(*node, source, table))
        .count()
}

fn is_assertion(node: Node, source: &[u8], table: &Assertions) -> bool {
    let kind = node.kind();
    table.statements.contains(&kind)
        || (table.calls.contains(&kind)
            && callee(node, source, table).is_some_and(|path| matches_any(&path, table.patterns)))
}

/// The callee of a call: its text before the arguments, as a dotted path; none unless plain.
fn callee(node: Node, source: &[u8], table: &Assertions) -> Option<String> {
    let end = node
        .children(&mut node.walk())
        .find(|child| table.arguments.contains(&child.kind()))
        .map_or(node.end_byte(), |child| child.start_byte());
    let head = text(node, source).get(..end - node.start_byte())?;
    let head = head.trim().trim_end_matches('!');
    if !head
        .chars()
        .all(|c| c.is_alphanumeric() || matches!(c, '_' | '.' | ':'))
    {
        return None;
    }
    let path = head.replace("::", ".");
    is_plain(&path).then_some(path)
}

pub(crate) fn is_plain(path: &str) -> bool {
    !path.is_empty()
        && path.split('.').all(|segment| {
            segment
                .chars()
                .next()
                .is_some_and(|c| c.is_alphabetic() || c == '_')
                && segment.chars().all(|c| c.is_alphanumeric() || c == '_')
        })
}

fn matches_any(path: &str, patterns: &[&str]) -> bool {
    patterns.iter().any(|pattern| glob(pattern, path))
}

/// Whether `text` matches `pattern`, where `*` stands for any run of characters.
pub(crate) fn glob(pattern: &str, text: &str) -> bool {
    match pattern.split_once('*') {
        None => pattern == text,
        Some((prefix, rest)) => text.strip_prefix(prefix).is_some_and(|tail| {
            (0..=tail.len())
                .filter(|index| tail.is_char_boundary(*index))
                .any(|index| glob(rest, &tail[index..]))
        }),
    }
}

#[cfg(test)]
mod tests {
    use super::glob;

    #[test]
    fn globs() {
        let cases = [
            ("expect", "expect", true),
            ("expect", "expectTypeOf", false),
            ("assert*", "assert_eq", true),
            ("*.assert*", "self.assertEqual", true),
            ("*.assert*", "assertEqual", false),
            ("*.should.*", "a.b.should.equal", true),
            ("t.Error*", "t.Errorf", true),
        ];
        for (pattern, text, expected) in cases {
            assert_eq!(glob(pattern, text), expected, "{pattern} ~ {text}");
        }
    }
}
