#!/bin/sh
# Records jscpd's clones in the duplicate fixtures, which tests/duplicates_parity.rs compares against.
# The version is the one the duplicates module pins (packages/plugins/checks/duplicates); jscpd keeps
# a block when its last line minus its first is at least --min-lines, so 4 is tolva-metrics' 5 lines.
set -eu
cd "$(dirname "$0")/../tests/clones"
output="$(mktemp -d)"
npx -y jscpd@5.4.3 --min-tokens 50 --min-lines 4 --reporters json --output "$output" --silent --no-tips . >/dev/null
jq '[.duplicates[] | select(.format | IN("javascript", "typescript", "tsx", "python", "go", "rust", "java", "ruby")) | {format, tokens, lines, first: (.firstFile | {name, start, end}), second: (.secondFile | {name, start, end})}] | sort_by(.first.name)' \
  "$output/jscpd-report.json" > jscpd.json
rm -rf "$output"
