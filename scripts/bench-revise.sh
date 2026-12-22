#!/bin/sh
# The bench command of the perf recipe (`revise.bench`): builds this tree's engine and times it over
# the pinned corpus, printing a tolva-bench file on stdout. The corpus and the cargo target directory
# live in the user's cache, so the base and every change reuse them.
#
#   scripts/bench-revise.sh
set -eu
cd "$(dirname "$0")/.."
cache=${XDG_CACHE_HOME:-$HOME/.cache}/tolva/bench
mkdir -p "$cache"
crates/tolva-metrics/scripts/bench-corpus.sh "$cache/corpus" >&2
CARGO_TARGET_DIR="$cache/target" cargo build --locked --release --quiet -p tolva-metrics >&2
engine=$(mktemp "${TMPDIR:-/tmp}/tolva-bench-engine.XXXXXX")
trap 'rm -f "$engine"' EXIT
cp "$cache/target/release/tolva-metrics" "$engine"
chmod +x "$engine"
node scripts/bench-engine.ts --corpus "$cache/corpus" --head "$engine" --head-commit "$(git rev-parse HEAD)"
