//! Duplicate detection: blocks of equal tokens in two or more places of one language.

mod groups;
mod matches;
pub mod report;
mod source;
mod tokens;
mod winnow;

pub use report::{
    CloneGroup, DUPLICATES_SCHEMA_VERSION, DuplicatesReport, DuplicationTotals, FileDuplication,
    Location,
};
pub use source::Options;
pub use tokens::Abstraction;

use crate::collect::label;
use crate::languages;
use crate::lines::line_count;
use crate::timings::{Phase, time};
use rayon::prelude::*;
use source::Source;
use std::path::{Path, PathBuf};

/// Clone groups across `files`, tokenized in parallel; unsupported or unreadable files are left out.
pub fn duplicates(root: &Path, files: &[PathBuf], options: &Options) -> DuplicatesReport {
    let mut sources: Vec<Source> = files
        .par_iter()
        .filter_map(|path| read(root, path, options.abstraction))
        .collect();
    sources.sort_by(|a, b| a.path.cmp(&b.path));
    let (groups, files) = time(Phase::Groups, || {
        let groups = groups::groups(&sources, options);
        let files = groups::files(&sources, &groups);
        (groups, files)
    });
    DuplicatesReport {
        schema: DUPLICATES_SCHEMA_VERSION,
        min_tokens: options.min_tokens,
        min_lines: options.min_lines,
        totals: DuplicationTotals::of(&files, &groups),
        groups,
        files,
    }
}

/// The number of tokens of one parsed file, for the benchmarks.
pub(crate) fn tokens_of(
    root: tree_sitter::Node,
    source: &[u8],
    language: &languages::Compiled,
    abstraction: Abstraction,
) -> usize {
    tokens::tokens(root, source, language, abstraction).len()
}

fn read(root: &Path, path: &Path, abstraction: Abstraction) -> Option<Source> {
    let bytes = crate::read_source(path)?;
    source(label(root, path), &bytes, abstraction)
}

fn source(path: String, bytes: &[u8], abstraction: Abstraction) -> Option<Source> {
    let language = languages::for_path(Path::new(&path))?;
    let text = String::from_utf8_lossy(bytes).into_owned();
    let tree = language.parse(text.as_bytes())?;
    let tokens = time(Phase::Tokens, || {
        tokens::tokens(tree.root_node(), text.as_bytes(), language, abstraction)
    });
    Some(Source {
        path,
        language: language.language.id,
        lines: line_count(text.as_bytes()),
        hashes: tokens.iter().map(|token| token.hash).collect(),
        tokens,
        text,
    })
}
