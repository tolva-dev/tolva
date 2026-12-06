#!/bin/sh
# Records lizard's measurements of the golden fixtures, which tests/parity.rs compares against.
# The version is the one the complexity module pins (packages/plugins/checks/complexity).
# Sources stored as `<name>.fixture` are read from a copy under their real names, as the tests do.
set -eu
cd "$(dirname "$0")/../tests/fixtures"
copy="$(mktemp -d)"
cp -R . "$copy"
find "$copy" -name '*.fixture' -exec sh -c 'mv "$1" "${1%.fixture}"' _ {} \;
(cd "$copy" && uvx lizard@1.26.1 --csv .) | sed 's#"\./#"#g' | LC_ALL=C sort > lizard.csv
rm -rf "$copy"
