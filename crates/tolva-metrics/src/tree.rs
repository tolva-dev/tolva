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

/// Every node from `root` down, in the order of `traverse(root, |node| children(*node))`: the
/// last child first. One cursor and one stack serve the whole walk.
pub fn descendants(root: Node<'_>) -> impl Iterator<Item = Node<'_>> {
    descendants_where(root, |_| true)
}

/// The nodes from `root` down in the same order, not descending below the nodes `stop` accepts.
pub fn descendants_until<'t>(
    root: Node<'t>,
    stop: impl FnMut(&Node<'t>) -> bool,
) -> impl Iterator<Item = Node<'t>> {
    walk(root, stop, |_| true)
}

/// [`descendants`] without the nodes `keep` rejects and everything below them.
pub fn descendants_where<'t>(
    root: Node<'t>,
    keep: impl FnMut(&Node<'t>) -> bool,
) -> impl Iterator<Item = Node<'t>> {
    walk(root, |_| false, keep)
}

/// Depth-first, last child first: below every node `stop` rejects, the children `keep` accepts.
fn walk<'t>(
    root: Node<'t>,
    mut stop: impl FnMut(&Node<'t>) -> bool,
    mut keep: impl FnMut(&Node<'t>) -> bool,
) -> impl Iterator<Item = Node<'t>> {
    let mut stack = vec![root];
    let mut cursor = root.walk();
    std::iter::from_fn(move || {
        let node = stack.pop()?;
        if !stop(&node) {
            stack.extend(node.children(&mut cursor).filter(|child| keep(child)));
        }
        Some(node)
    })
}

pub fn children(node: Node<'_>) -> Vec<Node<'_>> {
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
