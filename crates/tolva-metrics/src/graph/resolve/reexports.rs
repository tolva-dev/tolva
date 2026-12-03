//! The items a file exports again (Rust's `pub use cart::Cart;`), so that an import of the item
//! through that file reaches the file that defines it.

use crate::graph::extract::Parsed;
use std::collections::HashMap;

/// Each re-exported item by its file and name, with the path it is re-exported from.
#[derive(Default)]
pub struct Reexports(HashMap<(String, String), String>);

impl Reexports {
    /// The named re-exports of `parsed`; a glob (`pub use a::*`) names no item.
    pub fn of<'p>(parsed: impl Iterator<Item = &'p Parsed>) -> Self {
        Self(
            parsed
                .flat_map(|file| file.imports.iter().map(move |raw| (file, raw)))
                .filter(|(_, raw)| raw.reexport && !raw.reference && raw.via.is_empty())
                .filter_map(|(file, raw)| {
                    Some(((file.path.clone(), item(&raw.spec)?), raw.spec.clone()))
                })
                .collect(),
        )
    }

    /// The path `name` is re-exported from in `path`.
    pub fn from(&self, path: &str, name: &str) -> Option<&str> {
        self.0
            .get(&(path.to_string(), name.to_string()))
            .map(String::as_str)
    }
}

/// The item a path ends with; none for a glob or a whole module (`self`).
fn item(spec: &str) -> Option<String> {
    let last = spec.rsplit("::").next()?;
    (!matches!(last, "*" | "self" | "crate" | "super")).then(|| last.to_string())
}

#[cfg(test)]
mod tests {
    use super::item;

    #[test]
    fn names_the_item_a_path_ends_with() {
        let cases = [
            ("cart::Cart", Some("Cart")),
            ("self::tax::rate", Some("rate")),
            ("cart::*", None),
            ("cart::self", None),
            ("Cart", Some("Cart")),
        ];
        for (spec, expected) in cases {
            assert_eq!(item(spec).as_deref(), expected, "{spec}");
        }
    }
}
