#!/usr/bin/env bash
# Builds build/python on Linux: the portable Python that the AppImage ships, with the backend dependencies.
set -euo pipefail

version="3.14.11"
build="20261215"
sha256="af8720bd1e0d71d84f3da6cbf0d8ac93fc1bc381e868f173c880a3f134bd0b19"
root="$(cd "$(dirname "$0")/.." && pwd)"
archive="$root/build/python-$version-linux-x86_64.tar.gz"
url="https://github.com/astral-sh/python-build-standalone/releases/download/$build/cpython-$version%2B$build-x86_64-unknown-linux-gnu-install_only_stripped.tar.gz"

mkdir -p "$root/build"
[ -f "$archive" ] || curl --fail --location --silent --show-error --output "$archive" "$url"
if ! echo "$sha256  $archive" | sha256sum --check --status; then
  rm -f "$archive"
  echo "O arquivo do Python baixado não confere com o esperado." >&2
  exit 1
fi

rm -rf "$root/build/python"
# The archive holds a single folder, named python.
tar -xzf "$archive" -C "$root/build"

"$root/build/python/bin/python3" -m pip install --quiet --disable-pip-version-check --no-compile --only-binary=:all: -r "$root/requirements.txt"
