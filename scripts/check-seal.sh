#!/bin/sh
# Run Seal against this checkout of RevealCheck and the pinned Gno examples.
set -eu
: "${GNOROOT:?Point GNOROOT to the Gno v1.8.1 source tree}"
root=$(CDPATH= cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cp "$GNOROOT/examples/gnowork.toml" "$work/"
cp -R "$GNOROOT/examples/gno.land/p/nt" "$root/realm" "$root/seal" "$work/"
cd "$work/seal"
gno fmt -diff .
gno lint .
gno test -v .
