//! Reading names out of the strings a pattern captures: commands, flags, and quoting.

use crate::tree::{children, text};
use tree_sitter::Node;

/// A string literal of any of the languages.
pub fn is_string(node: Node) -> bool {
    node.kind() == "string" || node.kind().ends_with("string_literal")
}

/// The text inside a literal's quotes, past a prefix such as Python's `r` or Rust's `r#`.
pub fn unquote(text: &str) -> &str {
    let quotes: &[char] = &['"', '\'', '`'];
    let start = text.find(quotes).unwrap_or(0);
    let prefix = &text[..start];
    let body = if prefix.chars().all(|c| c.is_ascii_alphabetic() || c == '#') {
        &text[start..]
    } else {
        text
    };
    body.trim_end_matches('#')
        .trim_start_matches(quotes)
        .trim_end_matches(quotes)
}

/// The value of a string literal.
pub fn string_value(node: Node, source: &[u8]) -> Option<String> {
    is_string(node).then(|| unquote(text(node, source)).to_string())
}

/// `node` when it is a string, else its string arguments.
pub fn strings(node: Node) -> Vec<Node> {
    if is_string(node) {
        return vec![node];
    }
    children(node)
        .into_iter()
        .filter(|each| is_string(*each))
        .collect()
}

pub fn first_string(node: Node) -> Option<Node> {
    strings(node).into_iter().next()
}

/// The first word of a command's usage (`serve [port]`), unless it is a placeholder (`$0`).
pub fn command_name(node: Node, source: &[u8]) -> Option<String> {
    let value = string_value(first_string(node)?, source)?;
    let word = value.split_whitespace().next()?;
    (!word.starts_with(['$', '<', '[', '-'])).then(|| word.to_string())
}

/// The long flag among the strings (`-f, --force <value>`), else the short one.
pub fn dashed_flag(node: Node, source: &[u8]) -> Option<String> {
    let tokens: Vec<String> = strings(node)
        .into_iter()
        .filter_map(|each| string_value(each, source))
        .flat_map(|value| flag_tokens(&value))
        .collect();
    let long = tokens.iter().find(|token| token.starts_with("--"));
    long.or(tokens.first()).cloned()
}

/// A flag as written, or a bare name as one: `force` is `--force`, `f` is `-f`.
pub fn named_flag(node: Node, source: &[u8]) -> Option<String> {
    let value = string_value(node, source)?;
    if let Some(flag) = dashed_flag(node, source) {
        return Some(flag);
    }
    let bare = value
        .chars()
        .all(|c| c.is_alphanumeric() || c == '-' || c == '_');
    match value.chars().count() {
        0 => None,
        1 => Some(format!("-{value}")),
        _ => bare.then(|| format!("--{value}")),
    }
}

/// The name a decorator gives its command: its first string, else `name=`.
pub fn decorator_name(args: Node, source: &[u8]) -> Option<String> {
    first_string(args)
        .or_else(|| keyword(args, "name", source))
        .and_then(|node| string_value(node, source))
}

/// The value of the keyword argument `name=` among `args`.
pub fn keyword<'t>(args: Node<'t>, name: &str, source: &[u8]) -> Option<Node<'t>> {
    children(args)
        .into_iter()
        .filter(|each| each.kind() == "keyword_argument")
        .find(|each| {
            each.child_by_field_name("name")
                .is_some_and(|key| text(key, source) == name)
        })
        .and_then(|each| each.child_by_field_name("value"))
}

/// `CamelCase` and `snake_case` as clap names them: `camel-case`, `snake-case`.
pub fn kebab(name: &str) -> String {
    let name = name.trim_start_matches("r#");
    let mut out = String::new();
    let mut previous: Option<char> = None;
    for c in name.chars() {
        if c.is_uppercase() && previous.is_some_and(|p| p.is_lowercase() || p.is_ascii_digit()) {
            out.push('-');
        }
        out.extend(c.to_lowercase());
        previous = Some(c);
    }
    out.replace('_', "-")
}

fn flag_tokens(value: &str) -> Vec<String> {
    value
        .split(|c: char| c.is_whitespace() || matches!(c, ',' | '|' | '=' | '/'))
        .filter(|token| {
            let rest = token.trim_start_matches('-');
            token.starts_with('-')
                && token.len() - rest.len() <= 2
                && rest.chars().next().is_some_and(char::is_alphanumeric)
        })
        .map(str::to_string)
        .collect()
}

#[cfg(test)]
mod tests {
    use super::{flag_tokens, kebab, unquote};

    #[test]
    fn unquotes() {
        let cases = [
            ("'a'", "a"),
            ("\"/x\"", "/x"),
            ("`raw`", "raw"),
            ("r\"x\"", "x"),
            ("r#\"x\"#", "x"),
            ("f'{a}'", "{a}"),
            ("clap::Parser", "clap::Parser"),
        ];
        for (text, expected) in cases {
            assert_eq!(unquote(text), expected, "{text}");
        }
    }

    #[test]
    fn reads_flag_tokens() {
        assert_eq!(
            flag_tokens("-p, --pizza-type <type>"),
            ["-p", "--pizza-type"]
        );
        assert_eq!(flag_tokens("--shout/--no-shout"), ["--shout", "--no-shout"]);
        assert_eq!(flag_tokens("--color=auto"), ["--color"]);
        assert_eq!(flag_tokens("a - b ---c"), Vec::<String>::new());
    }

    #[test]
    fn kebabs() {
        assert_eq!(kebab("AddRemote"), "add-remote");
        assert_eq!(kebab("dry_run"), "dry-run");
        assert_eq!(kebab("r#type"), "type");
        assert_eq!(kebab("HTTPServer"), "httpserver");
    }
}
