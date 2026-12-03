#!/bin/sh
# Usage: install-tools.sh <tools>
# Installs the npm and PyPI tools tools.txt lists for the selected tools ("all", or names separated
# by spaces) at their pinned versions. Runs as root while the image is built.
set -eu

table=$(dirname "$0")/tools.txt
selection=$1

selected() {
  [ "$selection" = all ] && return 0
  case " $selection " in *" $1 "*) return 0 ;; *) return 1 ;; esac
}

install_npm() {
  npm install --global --no-audit --no-fund "$1@$2"
}

install_pip() {
  if [ ! -x /opt/python-tools/bin/pip ]; then
    apt-get update
    apt-get install -y --no-install-recommends python3-venv
    rm -rf /var/lib/apt/lists/*
    python3 -m venv /opt/python-tools
  fi
  /opt/python-tools/bin/pip install --no-cache-dir "$1==$2"
  ln -sf "/opt/python-tools/bin/$1" "/usr/local/bin/$1"
}

grep -v '^#' "$table" | while read -r name version source _rest; do
  if [ "$source" != binary ] && selected "$name"; then
    "install_$source" "$name" "$version"
  fi
done
npm cache clean --force
