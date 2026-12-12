#!/usr/bin/env bash
# Read-only. No wallet or local key is required.
set -eu
cd "$(dirname "$0")/.."
realm=$(cut -d'"' -f2 < realm/gnomod.toml | head -n1)
rpc=${RPC:-https://onyx.rpc.onbloc.xyz:443}
gnokey query vm/qpkgmeta_json -data "$realm" -remote "$rpc"
