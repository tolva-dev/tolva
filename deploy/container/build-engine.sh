#!/bin/sh
# Usage: build-engine.sh <arch> <dir>
# Cross-builds tolva-metrics from crates/ for the image's architecture into <dir>, as the engine's
# release does: the toolchain rust-toolchain.toml pins, cargo-zigbuild against glibc 2.17, and zig
# and cargo-zigbuild from crates/tolva-metrics/scripts/install-toolchain.sh, checked by SHA-256.
set -eu

case $1 in
  amd64) target=x86_64-unknown-linux-gnu ;;
  arm64) target=aarch64-unknown-linux-gnu ;;
  *) echo "no engine build for $1" >&2 && exit 1 ;;
esac

toolchain=$(crates/tolva-metrics/scripts/install-toolchain.sh zig /opt/toolchain | paste -sd : -)
PATH=$toolchain:$PATH
rustup target add "$target"
cargo zigbuild --locked --release -p tolva-metrics --target "$target.2.17"
install -D -m 755 "target/$target/release/tolva-metrics" "$2/tolva-metrics"
