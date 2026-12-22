//! Magic numbers: number literals in functions that no declaration, keyword, or label names.

use super::report::Smell;
use super::scan::Scan;
use crate::tree::text;
use tree_sitter::Node;

/// Values common enough to explain themselves.
const ALLOWED: &[f64] = &[0.0, 1.0, 2.0, 10.0, 100.0, 1000.0];

pub fn smells(nodes: &[Node], scan: &Scan) -> Vec<Smell> {
    nodes
        .iter()
        .filter(|node| is_magic(**node, scan))
        .map(|node| {
            scan.smell(
                "magic-number",
                *node,
                Some(text(*node, scan.source).to_string()),
                None,
            )
        })
        .collect()
}

fn is_magic(node: Node, scan: &Scan) -> bool {
    let numbers = &scan.table.numbers;
    numbers.kinds.contains(&node.kind())
        && value(text(node, scan.source)).is_some_and(|value| !ALLOWED.contains(&value))
        && std::iter::successors(node.parent(), Node::parent).any(|each| scan.is_function(each))
        && !is_named(node, scan)
        && !std::iter::successors(node.parent(), Node::parent)
            .any(|each| numbers.outside.contains(&each.kind()))
}

/// The value of a decimal literal, without separators and type suffixes; none for hexadecimal,
/// octal, and binary literals, which spell bit patterns.
fn value(literal: &str) -> Option<f64> {
    let lower = literal.to_ascii_lowercase();
    if ["0x", "0o", "0b"]
        .iter()
        .any(|prefix| lower.starts_with(prefix))
    {
        return None;
    }
    let digits: String = lower.chars().filter(|c| *c != '_').collect();
    let end = digits
        .char_indices()
        .find(|(index, c)| !is_numeric(&digits, *index, *c))
        .map_or(digits.len(), |(index, _)| index);
    digits[..end].parse().ok()
}

fn is_numeric(digits: &str, index: usize, c: char) -> bool {
    let previous = digits[..index].chars().last();
    c.is_ascii_digit()
        || c == '.'
        || (c == 'e'
            && digits[index + 1..]
                .starts_with(|next: char| next.is_ascii_digit() || next == '-' || next == '+'))
        || ((c == '-' || c == '+') && previous == Some('e'))
}

/// The whole value of a declaration, keyword argument, default, or label, past wrappers.
fn is_named(node: Node, scan: &Scan) -> bool {
    let numbers = &scan.table.numbers;
    let mut child = node;
    let mut parent = node.parent();
    while let Some(each) = parent.filter(|each| numbers.wrappers.contains(&each.kind())) {
        child = each;
        parent = each.parent();
    }
    parent.is_some_and(|parent| {
        numbers.named.iter().any(|(kind, field)| {
            *kind == parent.kind()
                && (field.is_empty()
                    || parent
                        .child_by_field_name(field)
                        .is_some_and(|value| value.id() == child.id()))
        })
    })
}

#[cfg(test)]
mod tests {
    use super::value;

    #[test]
    fn reads_decimal_values() {
        let cases = [
            ("42", Some(42.0)),
            ("1_000", Some(1000.0)),
            ("0u8", Some(0.0)),
            ("2.5f64", Some(2.5)),
            ("1e3", Some(1000.0)),
            ("100L", Some(100.0)),
            ("0x1f", None),
            ("0b101", None),
        ];
        for (literal, expected) in cases {
            assert_eq!(value(literal), expected, "{literal}");
        }
    }
}
