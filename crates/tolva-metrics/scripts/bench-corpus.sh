#!/bin/sh
# Prepares the pinned benchmark corpus: this repository at a fixed commit, cloned into <dir> from the
# local clone (or TOLVA_BENCH_SOURCE, such as the GitHub URL) and checked against the commit and
# tree hashes, which are git's checksums of every file. Reuses <dir> when it already matches.
#
#   crates/tolva-metrics/scripts/bench-corpus.sh <dir>
set -eu
commit=8b46009aa0fbef1328bbb284a33e451383bd3976
tree=4c702f310dfb542a143332a0f97d574435c94fd5
dir=${1:?usage: bench-corpus.sh <dir>}
source=${TOLVA_BENCH_SOURCE:-$(git -C "$(dirname "$0")" rev-parse --show-toplevel)}

matches() {
  [ "$(git -C "$dir" rev-parse HEAD 2>/dev/null)" = "$commit" ] &&
    [ "$(git -C "$dir" rev-parse 'HEAD^{tree}')" = "$tree" ] &&
    [ -z "$(git -C "$dir" status --porcelain --ignored)" ]
}

if [ -d "$dir" ] && matches; then exit 0; fi
rm -rf "$dir"
git clone --quiet --no-checkout "$source" "$dir"
git -C "$dir" cat-file -e "$commit^{commit}" 2>/dev/null ||
  git -C "$dir" fetch --quiet https://github.com/tolva-dev/tolva.git "$commit"
git -C "$dir" -c advice.detachedHead=false checkout --quiet "$commit"
matches || { echo "bench-corpus: $dir does not match $commit" >&2; exit 1; }
