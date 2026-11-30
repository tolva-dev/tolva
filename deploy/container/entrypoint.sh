#!/bin/sh
# Starts tolva with the given arguments. A GitHub token may come from a file (a Docker or Compose
# secret) through GH_TOKEN_FILE, so it never has to sit in the container's environment definition.
set -eu

if [ -n "${GH_TOKEN_FILE:-}" ] && [ -z "${GH_TOKEN:-}" ]; then
  GH_TOKEN=$(cat "$GH_TOKEN_FILE")
  export GH_TOKEN
fi

exec tolva "$@"
