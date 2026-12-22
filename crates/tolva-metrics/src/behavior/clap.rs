//! clap's derive API: subcommands are the variants of an enum deriving `Subcommand`, flags the
//! fields with `long` or `short` of a struct deriving `Parser` or `Args` (or of such a variant).

use super::names::kebab;
use crate::tree::text;
use tree_sitter::Node;

/// The command a variant of a `Subcommand` enum declares, renamed by `name = "…"`.
pub fn subcommand(variant: Node, source: &[u8]) -> Option<String> {
    let item = variant.parent()?.parent()?.parent()?;
    if item.kind() != "enum_item" || !derives(item, &["Subcommand"], source) {
        return None;
    }
    let attributes = attributes(variant.parent()?, source);
    let skipped = ["flatten", "external_subcommand", "skip"];
    if attributes
        .iter()
        .any(|each| words(each).any(|word| skipped.contains(&word)))
    {
        return None;
    }
    let renamed = attributes.iter().find_map(|each| value(each, "name"));
    Some(renamed.unwrap_or_else(|| kebab(text(variant, source))))
}

/// The flag a field declares: `--name` with `long`, `-n` with only `short`, none for a positional.
pub fn flag(field: Node, source: &[u8]) -> Option<String> {
    let declaration = field.parent()?;
    if !in_parser(declaration, source) {
        return None;
    }
    let attributes: Vec<String> = attributes(declaration, source)
        .into_iter()
        .filter(|each| each.starts_with("arg(") || each.starts_with("clap("))
        .collect();
    let name = kebab(text(field, source));
    let has = |key: &str| {
        attributes
            .iter()
            .any(|each| words(each).any(|word| word == key))
    };
    let given = |key: &str| attributes.iter().find_map(|each| value(each, key));
    if let Some(long) = given("long") {
        return Some(format!("--{long}"));
    }
    if has("long") {
        return Some(format!("--{name}"));
    }
    let short = given("short").or_else(|| has("short").then(|| name.chars().take(1).collect()));
    short.map(|short| format!("-{short}"))
}

/// The field belongs to a struct deriving `Parser` or `Args`, or a variant of a `Subcommand` enum.
fn in_parser(declaration: Node, source: &[u8]) -> bool {
    let Some(owner) = declaration.parent().and_then(|list| list.parent()) else {
        return false;
    };
    match owner.kind() {
        "struct_item" => derives(owner, &["Parser", "Args"], source),
        "enum_variant" => owner
            .parent()
            .and_then(|list| list.parent())
            .is_some_and(|item| derives(item, &["Subcommand"], source)),
        _ => false,
    }
}

fn derives(item: Node, traits: &[&str], source: &[u8]) -> bool {
    attributes(item, source)
        .iter()
        .filter(|each| each.starts_with("derive("))
        .any(|each| words(each).any(|word| traits.contains(&word)))
}

/// The attributes written before an item, without `#[` and `]`, past comments.
fn attributes(node: Node, source: &[u8]) -> Vec<String> {
    std::iter::successors(node.prev_sibling(), Node::prev_sibling)
        .filter(|each| !each.kind().ends_with("comment"))
        .take_while(|each| each.kind() == "attribute_item")
        .filter_map(|each| each.named_child(0))
        .map(|attribute| text(attribute, source).split_whitespace().collect())
        .collect()
}

fn words(attribute: &str) -> impl Iterator<Item = &str> {
    attribute
        .split(|c: char| !(c.is_alphanumeric() || c == '_'))
        .filter(|word| !word.is_empty())
}

/// The quoted value of `key = "…"` (or `'…'`) in an attribute, written without spaces.
fn value(attribute: &str, key: &str) -> Option<String> {
    attribute.match_indices(key).find_map(|(index, _)| {
        let before = attribute[..index].chars().next_back();
        if before.is_some_and(|c| c.is_alphanumeric() || c == '_') {
            return None;
        }
        let rest = attribute[index + key.len()..].strip_prefix('=')?;
        let quote = rest.chars().next().filter(|c| matches!(c, '"' | '\''))?;
        let inner = &rest[1..];
        inner.find(quote).map(|end| inner[..end].to_string())
    })
}

#[cfg(test)]
mod tests {
    use super::value;

    #[test]
    fn reads_attribute_values() {
        assert_eq!(
            value("arg(long=\"dry\",short='n')", "long"),
            Some("dry".into())
        );
        assert_eq!(
            value("arg(long=\"dry\",short='n')", "short"),
            Some("n".into())
        );
        assert_eq!(value("arg(long)", "long"), None);
        assert_eq!(value("command(subname=\"x\")", "name"), None);
    }
}
