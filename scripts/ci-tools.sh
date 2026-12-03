#!/usr/bin/env bash
# Prepares a GitHub Actions job to measure tolva with every local analysis tool: installs the
# release binaries at the versions the plugins pin (scripts/ci-tools.test.ts keeps them in step),
# each checked against its SHA-256, plus uv for the PyPI tools, and writes an owner config that
# lets tolva fetch the pinned npm and PyPI packages (tools.fetch, tools.fetchInCi).
set -euo pipefail

bin_dir="$RUNNER_TEMP/bin"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

# install_tool <name> <version> <sha256> <url> [member...]: a raw binary when no member is given.
install_tool() {
  local name=$1 version=$2 sha256=$3 url=$4 members=("${@:5}")
  local file="$work/${url##*/}"
  curl --fail --silent --show-error --location --retry 3 --output "$file" "$url"
  echo "$sha256  $file" | sha256sum --check --quiet
  if [ ${#members[@]} -eq 0 ]; then
    install -m 0755 "$file" "$bin_dir/$name"
  else
    tar -xzf "$file" -C "$work" "${members[@]}"
    for member in "${members[@]}"; do install -m 0755 "$work/$member" "$bin_dir/"; done
  fi
  echo "installed $name $version"
}

mkdir -p "$bin_dir"
gh_releases=https://github.com
install_tool gitleaks 8.30.1 551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb \
  "$gh_releases/gitleaks/gitleaks/releases/download/v8.30.1/gitleaks_8.30.1_linux_x64.tar.gz" gitleaks
install_tool actionlint 1.7.12 8aca8db96f1b94770f1b0d72b6dddcb1ebb8123cb3712530b08cc387b349a3d8 \
  "$gh_releases/rhysd/actionlint/releases/download/v1.7.12/actionlint_1.7.12_linux_amd64.tar.gz" actionlint
install_tool osv-scanner 2.7.1 fb7dab19a8bd9bbe5c3189f09d4b7ee1820c9553a23bac202648a56efd2f6ee8 \
  "$gh_releases/google/osv-scanner/releases/download/v2.7.1/osv-scanner_linux_amd64"
install_tool shellcheck 0.11.0 b7af85e41cc99489dcc21d66c6d5f3685138f06d34651e6d34b42ec6d54fe6f6 \
  "$gh_releases/koalaman/shellcheck/releases/download/v0.11.0/shellcheck-v0.11.0.linux.x86_64.tar.gz" \
  shellcheck-v0.11.0/shellcheck
install_tool cargo-machete 0.10.1 785d381985140ffa172246d82089adeb7f2eb9c774d961c48f77a4494023afb5 \
  "$gh_releases/bnjbvr/cargo-machete/releases/download/v0.10.1/cargo-machete-v0.10.1-x86_64-unknown-linux-musl.tar.gz" \
  cargo-machete-v0.10.1-x86_64-unknown-linux-musl/cargo-machete
install_tool uv 0.13.10 bf65ac1a0af10f92c522d91ac096c7c0a39657647b155577e7836c2cbbb4526c \
  "$gh_releases/astral-sh/uv/releases/download/0.13.10/uv-x86_64-unknown-linux-gnu.tar.gz" \
  uv-x86_64-unknown-linux-gnu/uv uv-x86_64-unknown-linux-gnu/uvx
echo "$bin_dir" >> "$GITHUB_PATH"

config="$RUNNER_TEMP/tolva-config.yml"
printf 'tools:\n  fetch: true\n  fetchInCi: true\n' > "$config"
echo "TOLVA_CONFIG=$config" >> "$GITHUB_ENV"
