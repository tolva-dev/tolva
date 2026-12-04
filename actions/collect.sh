#!/usr/bin/env bash
# Copies the reports a job produced into <dir>/<artifact name>/, the layout tolva reads with
# --artifacts. Reads LCOV, JUNIT, SARIF, LICENSES, and BENCH (each optional); prints nothing but notes.
# Usage: collect.sh <dir>
set -euo pipefail

dir=$1
mkdir -p "$dir"
collect() {
  [ -n "$2" ] || return 0
  [ -e "$2" ] || { echo "tolva: $2 not found, skipping $1"; return 0; }
  mkdir -p "$dir/$1"
  if [ -d "$2" ]; then cp -R "$2"/. "$dir/$1/"; else cp "$2" "$dir/$1/"; fi
}
collect tolva-coverage "${LCOV:-}"
collect tolva-tests "${JUNIT:-}"
collect tolva-findings "${SARIF:-}"
collect tolva-sbom "${LICENSES:-}"
collect tolva-bench "${BENCH:-}"
