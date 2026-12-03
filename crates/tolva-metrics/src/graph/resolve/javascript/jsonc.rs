//! JSON with comments and trailing commas, as `tsconfig.json` allows.

/// Parses `text` after dropping `//` and `/* */` comments and trailing commas outside strings.
pub fn parse(text: &str) -> Option<serde_json::Value> {
    serde_json::from_str(&without_trailing_commas(&without_comments(text))).ok()
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum State {
    Code,
    String,
    Escape,
    Line,
    Block,
    BlockEnd,
}

fn without_comments(text: &str) -> String {
    let chars: Vec<char> = text.chars().collect();
    let mut out = String::with_capacity(text.len());
    let mut state = State::Code;
    let mut index = 0;
    while let Some(&c) = chars.get(index) {
        let next = chars.get(index + 1).copied();
        state = match (state, c, next) {
            (State::Code, '/', Some('/')) => State::Line,
            (State::Code, '/', Some('*')) => {
                index += 1;
                State::Block
            }
            (State::Code, '"', _) => keep(&mut out, c, State::String),
            (State::Code, _, _) | (State::String, '"', _) | (State::Line, '\n', _) => {
                keep(&mut out, c, State::Code)
            }
            (State::String, '\\', _) => keep(&mut out, c, State::Escape),
            (State::String | State::Escape, _, _) => keep(&mut out, c, State::String),
            (State::Line, _, _) => State::Line,
            (State::Block, '*', Some('/')) => State::BlockEnd,
            (State::Block, _, _) => State::Block,
            (State::BlockEnd, _, _) => State::Code,
        };
        index += 1;
    }
    out
}

fn keep(out: &mut String, c: char, state: State) -> State {
    out.push(c);
    state
}

/// Drops a `,` followed only by whitespace before `}` or `]`; strings are left alone.
fn without_trailing_commas(text: &str) -> String {
    let chars: Vec<char> = text.chars().collect();
    let mut in_string = false;
    let mut escaped = false;
    chars
        .iter()
        .enumerate()
        .filter(|(index, c)| {
            let code = !in_string;
            match (in_string, escaped, **c) {
                (true, true, _) => escaped = false,
                (true, false, '\\') => escaped = true,
                (_, _, '"') => in_string = !in_string,
                _ => {}
            }
            !(code && **c == ',' && closes(&chars[index + 1..]))
        })
        .map(|(_, c)| *c)
        .collect()
}

fn closes(rest: &[char]) -> bool {
    rest.iter()
        .find(|c| !c.is_whitespace())
        .is_some_and(|c| matches!(c, '}' | ']'))
}

#[cfg(test)]
mod tests {
    use super::parse;

    #[test]
    fn reads_comments_and_trailing_commas() {
        let text = r#"{
          // paths
          "compilerOptions": { /* base */ "baseUrl": ".", "paths": { "@/*": ["src/*",], }, },
          "url": "http://x//y"
        }"#;
        let value = parse(text).expect("parses");
        assert_eq!(value["compilerOptions"]["paths"]["@/*"][0], "src/*");
        assert_eq!(value["url"], "http://x//y");
    }
}
