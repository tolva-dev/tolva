use anyhow::{Context, Result};
use clap::{Args, Parser, Subcommand};
use serde::Serialize;
use std::io::{Read, Write};
use std::path::PathBuf;
use tolva_metrics::duplicates::{Abstraction, Options};
use tolva_metrics::history::Options as HistoryOptions;

/// Size and complexity metrics of source files, their duplicated blocks, their import graph, their
/// API signatures, or hotspots from git history, as JSON on stdout.
#[derive(Parser)]
#[command(version, args_conflicts_with_subcommands = true)]
struct Cli {
    #[command(subcommand)]
    command: Option<Command>,
    #[command(flatten)]
    metrics: Metrics,
}

#[derive(Subcommand)]
enum Command {
    /// Signatures of named functions and methods outside other functions, exported or not.
    Api(Graph),
    /// Blocks of code repeated across files, grouped by the block.
    Duplicates(Duplicates),
    /// The import graph: coupling per file and directory, cycles, and exported API surface.
    Graph(Graph),
    /// Churn, age, authors, change coupling, and hotspots from the git history.
    History(History),
}

#[derive(Args)]
struct Metrics {
    /// Files or directories to measure, relative to the root; the root when none are given.
    paths: Vec<PathBuf>,
    /// The directory paths are resolved against and reported relative to.
    #[arg(long, default_value = ".")]
    root: PathBuf,
    /// Measure only the files listed in this file, one per line ("-" reads stdin).
    #[arg(long, value_name = "FILE")]
    changed: Option<PathBuf>,
    /// Indent the JSON.
    #[arg(long)]
    pretty: bool,
}

#[derive(Args)]
struct Duplicates {
    /// Files or directories to compare, relative to the root; the root when none are given.
    paths: Vec<PathBuf>,
    /// The directory paths are resolved against and reported relative to.
    #[arg(long, default_value = ".")]
    root: PathBuf,
    /// The fewest tokens a reported block has.
    #[arg(long, default_value_t = 50)]
    min_tokens: usize,
    /// The fewest lines a reported block spans at its first location.
    #[arg(long, default_value_t = 5)]
    min_lines: usize,
    /// Compare identifiers by kind, so copies with renamed variables match.
    #[arg(long)]
    abstract_identifiers: bool,
    /// Compare literals by kind, so copies with other strings and numbers match.
    #[arg(long)]
    abstract_literals: bool,
    /// Indent the JSON.
    #[arg(long)]
    pretty: bool,
}

#[derive(Args)]
struct History {
    /// The repository.
    #[arg(long, default_value = ".")]
    root: PathBuf,
    /// The commit the window ends at.
    #[arg(long, default_value = "HEAD")]
    rev: String,
    /// The window: days before the commit's time.
    #[arg(long, value_name = "DAYS", default_value_t = 180)]
    since: u32,
    /// The fewest commits a reported pair of files shares.
    #[arg(long, default_value_t = 3)]
    min_coupling: usize,
    /// Commits changing more files than this are left out of coupling.
    #[arg(long, default_value_t = 30)]
    max_changeset: usize,
    /// Indent the JSON.
    #[arg(long)]
    pretty: bool,
}

/// The arguments of `graph` and `api`.
#[derive(Args)]
struct Graph {
    /// Files or directories to read, relative to the root; the root when none are given.
    paths: Vec<PathBuf>,
    /// The directory paths are resolved against and reported relative to.
    #[arg(long, default_value = ".")]
    root: PathBuf,
    /// Indent the JSON.
    #[arg(long)]
    pretty: bool,
}

fn main() -> Result<()> {
    match Cli::parse() {
        Cli {
            command: Some(Command::Duplicates(args)),
            ..
        } => duplicates(&args),
        Cli {
            command: Some(Command::History(args)),
            ..
        } => history(&args),
        Cli {
            command: Some(Command::Graph(args)),
            ..
        } => graph(&args),
        Cli {
            command: Some(Command::Api(args)),
            ..
        } => api(&args),
        Cli { metrics, .. } => metrics_of(&metrics),
    }
}

fn metrics_of(args: &Metrics) -> Result<()> {
    let files = match &args.changed {
        Some(list) => tolva_metrics::changed(&args.root, &read_list(list)?),
        None => tolva_metrics::discover(&args.root, &args.paths),
    };
    print(&tolva_metrics::analyze(&args.root, &files), args.pretty)
}

fn duplicates(args: &Duplicates) -> Result<()> {
    let options = Options {
        min_tokens: args.min_tokens.max(1),
        min_lines: args.min_lines,
        abstraction: Abstraction {
            identifiers: args.abstract_identifiers,
            literals: args.abstract_literals,
        },
    };
    let files = tolva_metrics::discover(&args.root, &args.paths);
    let report = tolva_metrics::duplicates::duplicates(&args.root, &files, &options);
    print(&report, args.pretty)
}

fn history(args: &History) -> Result<()> {
    let options = HistoryOptions {
        rev: args.rev.clone(),
        days: args.since,
        min_coupling: args.min_coupling,
        max_changeset: args.max_changeset,
    };
    print(
        &tolva_metrics::history::history(&args.root, &options)?,
        args.pretty,
    )
}

fn graph(args: &Graph) -> Result<()> {
    let files = tolva_metrics::discover(&args.root, &args.paths);
    print(
        &tolva_metrics::graph::graph(&args.root, &files),
        args.pretty,
    )
}

fn api(args: &Graph) -> Result<()> {
    let files = tolva_metrics::discover(&args.root, &args.paths);
    print(&tolva_metrics::api::api(&args.root, &files), args.pretty)
}

fn print(report: &impl Serialize, pretty: bool) -> Result<()> {
    let json = if pretty {
        serde_json::to_string_pretty(report)?
    } else {
        serde_json::to_string(report)?
    };
    writeln!(std::io::stdout().lock(), "{json}")?;
    Ok(())
}

fn read_list(path: &PathBuf) -> Result<String> {
    if path.as_os_str() == "-" {
        let mut text = String::new();
        std::io::stdin().read_to_string(&mut text)?;
        return Ok(text);
    }
    std::fs::read_to_string(path).with_context(|| format!("reading {}", path.display()))
}
