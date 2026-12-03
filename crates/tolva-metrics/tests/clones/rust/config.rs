/// Settings read from a `key = value` file.
pub fn settings(text: &str) -> Vec<(String, u32)> {
    text.lines()
        .map(str::trim)
        .filter(|line| !line.is_empty() && !line.starts_with('#'))
        .filter_map(|line| line.split_once('='))
        .filter_map(|(key, value)| Some((key.trim().to_string(), value.trim().parse().ok()?)))
        .collect()
}

pub fn first(text: &str) -> Option<(String, u32)> {
    settings(text).into_iter().next()
}
