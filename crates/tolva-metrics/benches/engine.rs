//! Benchmarks of tolva-metrics: each subcommand end to end, and each phase alone over files parsed
//! once, with allocations counted.
//!
//! The corpus is `TOLVA_BENCH_CORPUS`, the pinned snapshot `scripts/bench-corpus.sh` prepares, or
//! the crate's own test fixtures without it. `history` reads the corpus's repository at its pinned
//! commit, so it needs the snapshot.
//!
//!   cargo bench -p tolva-metrics --bench engine [-- <filter>]

use divan::{AllocProfiler, Bencher, black_box};
use std::path::{Path, PathBuf};
use std::sync::OnceLock;
use tolva_metrics::duplicates::Options;
use tolva_metrics::history::Options as HistoryOptions;
use tolva_metrics::phases::{self, Parsed};

#[global_allocator]
static ALLOC: AllocProfiler = AllocProfiler::system();

/// The commit `scripts/bench-corpus.sh` checks out.
const PINNED: &str = "8b46009aa0fbef1328bbb284a33e451383bd3976";

fn main() {
    divan::main();
}

mod subcommand {
    use super::{Bencher, HistoryOptions, Options, PINNED, corpus, files};

    #[divan::bench(sample_count = 10)]
    fn metrics(bencher: Bencher) {
        bencher.bench(|| tolva_metrics::analyze(corpus(), files()));
    }

    #[divan::bench(sample_count = 10)]
    fn duplicates(bencher: Bencher) {
        let options = Options::default();
        bencher.bench(|| tolva_metrics::duplicates::duplicates(corpus(), files(), &options));
    }

    #[divan::bench(sample_count = 10)]
    fn graph(bencher: Bencher) {
        bencher.bench(|| tolva_metrics::graph::graph(corpus(), files()));
    }

    #[divan::bench(sample_count = 10)]
    fn api(bencher: Bencher) {
        bencher.bench(|| tolva_metrics::api::api(corpus(), files()));
    }

    #[divan::bench(sample_count = 10)]
    fn history(bencher: Bencher) {
        let options = HistoryOptions {
            rev: PINNED.to_string(),
            ..HistoryOptions::default()
        };
        if tolva_metrics::history::history(corpus(), &options).is_err() {
            eprintln!(
                "history: skipped, {} is not the pinned snapshot",
                corpus().display()
            );
            return;
        }
        bencher.bench(|| tolva_metrics::history::history(corpus(), &options));
    }
}

mod phase {
    use super::{Bencher, Parsed, black_box, parsed, sources};

    #[divan::bench(sample_count = 20)]
    fn parse(bencher: Bencher) {
        bencher.bench(|| {
            sources()
                .iter()
                .filter_map(|(path, source)| tolva_metrics::phases::parse(path, source.clone()))
                .count()
        });
    }

    fn each(bencher: Bencher, phase: fn(&Parsed) -> usize) {
        bencher.bench(|| {
            parsed()
                .iter()
                .map(|file| black_box(phase(file)))
                .sum::<usize>()
        });
    }

    #[divan::bench(sample_count = 20)]
    fn lines(bencher: Bencher) {
        each(bencher, Parsed::lines);
    }

    #[divan::bench(sample_count = 20)]
    fn functions(bencher: Bencher) {
        each(bencher, Parsed::functions);
    }

    #[divan::bench(sample_count = 20)]
    fn smells(bencher: Bencher) {
        each(bencher, Parsed::smells);
    }

    #[divan::bench(sample_count = 20)]
    fn assertions(bencher: Bencher) {
        each(bencher, Parsed::assertions);
    }

    #[divan::bench(sample_count = 20)]
    fn tokens(bencher: Bencher) {
        each(bencher, Parsed::tokens);
    }

    #[divan::bench(sample_count = 20)]
    fn imports(bencher: Bencher) {
        each(bencher, Parsed::imports);
    }
}

fn corpus() -> &'static Path {
    static CORPUS: OnceLock<PathBuf> = OnceLock::new();
    CORPUS.get_or_init(|| {
        std::env::var_os("TOLVA_BENCH_CORPUS").map_or_else(
            || Path::new(env!("CARGO_MANIFEST_DIR")).join("tests"),
            PathBuf::from,
        )
    })
}

fn files() -> &'static [PathBuf] {
    static FILES: OnceLock<Vec<PathBuf>> = OnceLock::new();
    FILES.get_or_init(|| tolva_metrics::discover(corpus(), &[]))
}

/// Every file's label and bytes, read once.
fn sources() -> &'static [(String, Vec<u8>)] {
    static SOURCES: OnceLock<Vec<(String, Vec<u8>)>> = OnceLock::new();
    SOURCES.get_or_init(|| {
        files()
            .iter()
            .filter_map(|path| {
                let source = std::fs::read(path).ok()?;
                Some((tolva_metrics::label(corpus(), path), source))
            })
            .collect()
    })
}

fn parsed() -> &'static [Parsed] {
    static PARSED: OnceLock<Vec<Parsed>> = OnceLock::new();
    PARSED.get_or_init(|| {
        sources()
            .iter()
            .filter_map(|(path, source)| phases::parse(path, source.clone()))
            .collect()
    })
}
