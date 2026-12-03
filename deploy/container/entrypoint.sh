#!/bin/sh
# Starts tolva with the given arguments. A GitHub token may come from a file (a Docker or Compose
# secret) through GH_TOKEN_FILE, so it never has to sit in the container's environment definition.
set -eu

if [ -n "${GH_TOKEN_FILE:-}" ] && [ -z "${GH_TOKEN:-}" ]; then
  GH_TOKEN=$(cat "$GH_TOKEN_FILE")
  export GH_TOKEN
fi

# Nothing of tolva runs yet when the container starts, so worktrees an earlier run of this container
# left in its temporary directory are stale; a restarted daemon may reuse the pid their owner marker
# names. Removing them leaves their clone entries prunable, and the daemon prunes them.
rm -rf "${TMPDIR:-/tmp}"/tolva-*

exec tolva "$@"
