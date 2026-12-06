//! Small helpers over tree-sitter syntax trees.

use tree_sitter::Node;

/// Depth-first traversal from `root`, where `expand` gives the items below a visited item.
pub fn traverse<T, I>(root: T, mut expand: impl FnMut(&T) -> I) -> impl Iterator<Item = T>
where
    I: IntoIterator<Item = T>,
{
    let mut stack = vec![root];
    std::iter::from_fn(move || {
        let item = stack.pop()?;
        stack.extend(expand(&item));
        Some(item)
    })
}

pub fn children(node: Node<'_>) -> Vec<Node<'_>> {
    // Leaves are most of a tree; skip allocating a cursor for them.
    if node.child_count() == 0 {
        return Vec::new();
    }
    node.children(&mut node.walk()).collect()
}

/// The zero-based rows a node covers; a trailing newline does not reach into the next row.
pub fn rows(node: Node) -> std::ops::RangeInclusive<usize> {
    let (start, end) = (node.start_position(), node.end_position());
    let last = if end.column == 0 && end.row > start.row {
        end.row - 1
    } else {
        end.row
    };
    start.row..=last
}

pub fn text<'s>(node: Node, source: &'s [u8]) -> &'s str {
    node.utf8_text(source).unwrap_or("")
}

/// Sets the flags of `rows`, shifted down by `offset`, ignoring rows outside `flags`.
pub fn mark_rows(flags: &mut [bool], rows: std::ops::RangeInclusive<usize>, offset: usize) {
    let start = rows.start().saturating_sub(offset).min(flags.len());
    let end = (rows.end() + 1).saturating_sub(offset).min(flags.len());
    flags[start..end.max(start)].fill(true);
}
