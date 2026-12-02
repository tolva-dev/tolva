//! The token stream duplicate detection compares: the leaves of the syntax tree without comments,
//! each string literal one token apart from the code of its interpolations.

use crate::language::Role;
use crate::languages::Compiled;
use crate::lines::is_comment;
use crate::tree::{children, traverse};
use tree_sitter::{Node, Point};

/// One token: the hash of its (possibly abstracted) text and the zero-based rows it covers.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Token {
    pub hash: u64,
    pub first: usize,
    pub last: usize,
}

/// Which tokens compare by kind instead of by text, so renamed copies match too.
#[derive(Clone, Copy, Debug, Default)]
pub struct Abstraction {
    pub identifiers: bool,
    pub literals: bool,
}

/// The tokens of the tree under `root` in source order.
pub fn tokens(
    root: Node,
    source: &[u8],
    language: &Compiled,
    abstraction: Abstraction,
) -> Vec<Token> {
    traverse(Item::Node(root), |item| expand(*item, language))
        .filter_map(|item| token(item, source, language, abstraction))
        .collect()
}

/// A syntax node, or a piece of a string literal between its interpolations.
#[derive(Clone, Copy)]
enum Item<'t> {
    Node(Node<'t>),
    Piece {
        start: usize,
        end: usize,
        from: Point,
        to: Point,
    },
}

/// The items under `item`, last first, so the traversal visits them in source order.
fn expand<'t>(item: Item<'t>, language: &Compiled) -> Vec<Item<'t>> {
    let Item::Node(node) = item else {
        return Vec::new();
    };
    let mut items = match language.role(node) {
        _ if is_comment(node, language) => Vec::new(),
        Some(Role::String) => pieces(node, language),
        _ => children(node).into_iter().map(Item::Node).collect(),
    };
    items.reverse();
    items
}

/// A string literal as the text between its interpolations, one token each, and their code.
fn pieces<'t>(node: Node<'t>, language: &Compiled) -> Vec<Item<'t>> {
    let holes: Vec<Node> = children(node)
        .into_iter()
        .filter(|child| language.role(*child) == Some(Role::Interpolation))
        .filter(|hole| hole.child_count() >= 2)
        .collect();
    let mut items = Vec::new();
    let mut from = (node.start_byte(), node.start_position());
    for hole in holes {
        let inner = children(hole);
        let (open, close) = (inner[0], inner[inner.len() - 1]);
        items.push(piece(from, (open.end_byte(), open.end_position())));
        items.extend(inner[1..inner.len() - 1].iter().copied().map(Item::Node));
        from = (close.start_byte(), close.start_position());
    }
    items.push(piece(from, (node.end_byte(), node.end_position())));
    items
}

fn piece<'t>((start, from): (usize, Point), (end, to): (usize, Point)) -> Item<'t> {
    Item::Piece {
        start,
        end,
        from,
        to,
    }
}

fn token(
    item: Item,
    source: &[u8],
    language: &Compiled,
    abstraction: Abstraction,
) -> Option<Token> {
    match item {
        Item::Piece {
            start,
            end,
            from,
            to,
        } => {
            let text = source.get(start..end).filter(|text| !text.is_empty())?;
            let value = if abstraction.literals {
                hash(LITERAL)
            } else {
                hash(text)
            };
            Some(at(value, from, to))
        }
        Item::Node(node) if is_leaf(node, language) => leaf_token(node, source, abstraction),
        Item::Node(_) => None,
    }
}

fn leaf_token(node: Node, source: &[u8], abstraction: Abstraction) -> Option<Token> {
    let kind = node.kind();
    let value = if abstraction.identifiers && is_identifier(kind) {
        hash(IDENTIFIER)
    } else if abstraction.literals && is_literal(kind) {
        hash(LITERAL)
    } else {
        hash(source.get(node.byte_range())?)
    };
    Some(at(value, node.start_position(), node.end_position()))
}

const IDENTIFIER: &[u8] = b"\0identifier";
const LITERAL: &[u8] = b"\0literal";

fn is_leaf(node: Node, language: &Compiled) -> bool {
    node.child_count() == 0 && node.start_byte() < node.end_byte() && !is_comment(node, language)
}

fn is_identifier(kind: &str) -> bool {
    kind.contains("identifier") || kind == "constant"
}

fn is_literal(kind: &str) -> bool {
    ["number", "integer", "float", "char", "literal"]
        .iter()
        .any(|part| kind.contains(part))
}

/// A token over `from..to`; an end at the start of a row does not reach into it.
fn at(hash: u64, from: Point, to: Point) -> Token {
    let last = if to.column == 0 && to.row > from.row {
        to.row - 1
    } else {
        to.row
    };
    Token {
        hash,
        first: from.row,
        last,
    }
}

/// FNV-1a: stable across runs and platforms, so reports are deterministic.
pub fn hash(bytes: &[u8]) -> u64 {
    bytes.iter().fold(0xcbf2_9ce4_8422_2325, |hash, byte| {
        (hash ^ u64::from(*byte)).wrapping_mul(0x0000_0100_0000_01b3)
    })
}
