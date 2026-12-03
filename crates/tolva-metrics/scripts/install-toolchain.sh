#!/bin/sh
# Installs a pinned cross-compilation toolchain into <dir> and prints the directories to put on the
# PATH, one per line as $GITHUB_PATH takes them: `zig` (zig and cargo-zigbuild, for the Linux
# builds) or `wasi-sdk` (clang with a WASI sysroot, for the wasm32-wasip1 build). Every download is
# checked against its SHA-256.
set -eu
tool=$1
dir=$2
mkdir -p "$dir"

fetch() { # url sha256 -> extracts into $dir
  file="$dir/$(basename "$1")"
  curl --fail --silent --show-error --location --retry 3 --output "$file" "$1"
  echo "$2  $file" | sha256sum --check --quiet
  tar -xf "$file" -C "$dir"
  rm "$file"
}

arch=$(uname -m)
case "$tool:$arch" in
zig:x86_64)
  fetch https://ziglang.org/download/0.15.1/zig-x86_64-linux-0.15.1.tar.xz \
    c61c5da6edeea14ca51ecd5e4520c6f4189ef5250383db33d01848293bfafe05
  fetch https://github.com/rust-cross/cargo-zigbuild/releases/download/v0.24.1/cargo-zigbuild-x86_64-unknown-linux-gnu.tar.xz \
    32581c8e13f27a807bb244aaaac870522f5b51263c766cf77b1a99771ce9fa5c
  path="$dir/zig-x86_64-linux-0.15.1:$dir/cargo-zigbuild-x86_64-unknown-linux-gnu"
  ;;
zig:aarch64)
  fetch https://ziglang.org/download/0.15.1/zig-aarch64-linux-0.15.1.tar.xz \
    bb4a8d2ad735e7fba764c497ddf4243cb129fece4148da3222a7046d3f1f19fe
  fetch https://github.com/rust-cross/cargo-zigbuild/releases/download/v0.24.1/cargo-zigbuild-aarch64-unknown-linux-gnu.tar.xz \
    70bb4c9cc71a6d16211b9079996e3cd588671053312adeff4d043499ed887601
  path="$dir/zig-aarch64-linux-0.15.1:$dir/cargo-zigbuild-aarch64-unknown-linux-gnu"
  ;;
wasi-sdk:x86_64)
  fetch https://github.com/WebAssembly/wasi-sdk/releases/download/wasi-sdk-34/wasi-sdk-34.0-x86_64-linux.tar.gz \
    b761e3a0721dbae9c09a0059e5fdb2bf917d1b4a8a7b430fb3b5aafb0984b2c4
  path="$dir/wasi-sdk-34.0-x86_64-linux/bin"
  ;;
*)
  echo "no pinned $tool for $arch" >&2
  exit 1
  ;;
esac
echo "$path" | tr : "\n"
