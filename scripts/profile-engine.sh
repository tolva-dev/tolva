#!/bin/sh
# Profiles tolva-metrics over the pinned benchmark corpus (or --corpus <dir>). The tools beyond
# cargo are optional; install the one a mode names:
#
#   scripts/profile-engine.sh [timings|allocs|samply|flamegraph] [--corpus <dir>] [-- <engine args>]
#
#   timings     per-phase durations from the engine's --timings flag, as the last line of stdout
#               (no extra tool; the default)
#   allocs      allocations per phase from the crate's divan benchmarks (no extra tool)
#   samply      a sampling profile opened in the Firefox Profiler (cargo install --locked samply)
#   flamegraph  an SVG flame graph via perf (cargo install --locked flamegraph)
#
# Engine args pick the subcommand, such as `-- graph`; the metrics of every file by default. On
# Linux, samply and perf need kernel.perf_event_paranoid at 1 or lower.
set -eu
cd "$(dirname "$0")/.."
mode=${1:-timings}
[ $# -gt 0 ] && shift
pinned=${TMPDIR:-/tmp}/tolva-bench-corpus
corpus=$pinned
while [ $# -gt 0 ]; do
  case $1 in
    --corpus) corpus=$2; shift 2 ;;
    --) shift; break ;;
    *) echo "profile-engine: unknown argument $1" >&2; exit 2 ;;
  esac
done
if [ "$corpus" = "$pinned" ]; then crates/tolva-metrics/scripts/bench-corpus.sh "$corpus"; fi

engine=target/profiling/tolva-metrics
build() { cargo build --locked --profile profiling -p tolva-metrics; }

case $mode in
  timings) build >&2 && { "$engine" "$@" --root "$corpus" --timings > /dev/null; } 2>&1 ;;
  allocs) TOLVA_BENCH_CORPUS=$corpus cargo bench --locked -p tolva-metrics --bench engine -- phase ;;
  samply) build && samply record -- "$engine" "$@" --root "$corpus" > /dev/null ;;
  flamegraph)
    CARGO_PROFILE_PROFILING_DEBUG=true cargo flamegraph --profile profiling -p tolva-metrics \
      --bin tolva-metrics -o target/flamegraph.svg -- "$@" --root "$corpus" > /dev/null
    echo "profile-engine: wrote target/flamegraph.svg" ;;
  *) echo "profile-engine: unknown mode $mode" >&2; exit 2 ;;
esac
