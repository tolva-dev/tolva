#!/bin/sh
# Records lizard's measurements of the golden fixtures, which tests/parity.rs compares against.
# The version is the one the complexity module pins (packages/plugins/checks/complexity).
set -eu
cd "$(dirname "$0")/../tests/fixtures"
uvx lizard@1.26.1 --csv . | sed 's#"\./#"#g' | LC_ALL=C sort > lizard.csv
