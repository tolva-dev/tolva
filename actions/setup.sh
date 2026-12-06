#!/usr/bin/env bash
# Builds tolva-ci (@tolva/ci) from the action's checkout and installs the metrics engine packages
# next to the bundle, as @tolva/cli installs them. Usage: setup.sh <tolva root>
set -euo pipefail

root=$1
pnpm_version=$(node -p "require('$root/package.json').packageManager.split('@')[1]")
command -v pnpm > /dev/null || npm install --global --silent "pnpm@$pnpm_version"
pnpm --dir "$root" install --frozen-lockfile --silent
pnpm --dir "$root" --filter @tolva/ci build > /dev/null

# The @tolva/metrics-* packages of the crate's version: npm picks this platform's and the
# WebAssembly one and skips the rest.
dist="$root/packages/ci/dist"
(cd "$root" && node scripts/engine-packages.ts manifest) > "$dist/package.json"
npm install --prefix "$dist" --no-package-lock --ignore-scripts --no-audit --no-fund --silent ||
  echo "tolva: the tolva-metrics packages are not installed; modules fall back to their other tools"
