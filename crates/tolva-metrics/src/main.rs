use anyhow::{Context, Result};
use clap::Parser;
use std::io::{Read, Write};
use std::path::PathBuf;

/// Size and complexity metrics of source files, as JSON on stdout.
#[derive(Parser)]
#[command(version)]
struct Cli {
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

fn main() -> Result<()> {
    let cli = Cli::parse();
    let files = match &cli.changed {
        Some(list) => tolva_metrics::changed(&cli.root, &read_list(list)?),
        None => tolva_metrics::discover(&cli.root, &cli.paths),
    };
    let report = tolva_metrics::analyze(&cli.root, &files);
    let json = if cli.pretty {
        serde_json::to_string_pretty(&report)?
    } else {
        serde_json::to_string(&report)?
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
