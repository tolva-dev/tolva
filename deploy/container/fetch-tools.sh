#!/bin/sh
# Usage: fetch-tools.sh <tools> <arch> <dir>
# Downloads the release binaries tools.txt lists for the selected tools ("all", or names separated
# by spaces) and the architecture into <dir>, checking each download against its pinned SHA-256.
set -eu

table=$(dirname "$0")/tools.txt
selection=$1
arch=$2
out=$3

selected() {
  [ "$selection" = all ] && return 0
  case " $selection " in *" $1 "*) return 0 ;; *) return 1 ;; esac
}

fetch() {
  work=$(mktemp -d)
  file=$work/$(basename "$2")
  curl -fsSL --retry 3 -o "$file" "$2"
  echo "$3  $file" | sha256sum -c -
  case $file in
    *.tar.gz)
      tar -xzf "$file" -C "$work"
      find "$work" -type f -name "$1" -exec install -m 755 {} "$out/$1" \;
      ;;
    *) install -m 755 "$file" "$out/$1" ;;
  esac
  rm -rf "$work"
}

mkdir -p "$out"
grep -v '^#' "$table" | while read -r name _version source tool_arch url sum; do
  if [ "$source" = binary ] && [ "$tool_arch" = "$arch" ] && selected "$name"; then
    fetch "$name" "$url" "$sum"
  fi
done
