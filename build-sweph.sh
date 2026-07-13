#!/usr/bin/env bash
# build-sweph.sh — cross-assemble the Windows chart-engine runtime on Linux.
#
# Produces sweph/python/ : the official Windows "embeddable" CPython plus the
# sidecar's two deps (flask, pyswisseph) unpacked into Lib/site-packages.
# No installer/registry/PATH involvement — main.js just spawns
#   resources/sweph/python/python.exe resources/sweph/app.py
#
# Versions mirror the production sidecar host (python 3.11 (newest with a pyswisseph cp-win wheel), Flask 3.1.3,
# pyswisseph 2.10.3.2) so desktop charts match the hosted ones. Like prod, no
# ephemeris data files are shipped — Swiss Ephemeris falls back to its built-in
# Moshier model, byte-identical to what the live sidecars compute.
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
OUT="$HERE/sweph/python"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

PYVER=3.11.9
PYZIP="python-$PYVER-embed-amd64.zip"

echo "── embeddable CPython $PYVER (win amd64)"
curl -fsSL -o "$WORK/$PYZIP" "https://www.python.org/ftp/python/$PYVER/$PYZIP"
rm -rf "$OUT"
mkdir -p "$OUT"
unzip -q "$WORK/$PYZIP" -d "$OUT"

echo "── wheels for win_amd64 / cp311"
pip3 download --quiet --dest "$WORK/wheels" \
  --platform win_amd64 --python-version 311 --only-binary=:all: \
  "pyswisseph==2.10.3.2" "flask==3.1.3"

echo "── unpack wheels into Lib/site-packages"
mkdir -p "$OUT/Lib/site-packages"
for w in "$WORK"/wheels/*.whl; do
  unzip -qo "$w" -d "$OUT/Lib/site-packages"
done

# The embeddable distro ignores site-packages unless listed in the ._pth file.
PTH="$OUT/python311._pth"
[ -f "$PTH" ] || { echo "FATAL: $PTH missing"; exit 1; }
grep -q "Lib/site-packages" "$PTH" || printf 'Lib/site-packages\n' >> "$PTH"

echo "── sanity"
ls "$OUT/python.exe" >/dev/null
find "$OUT/Lib/site-packages" -maxdepth 1 -iname 'swisseph*' -o -maxdepth 1 -iname 'flask*' | sort
find "$OUT/Lib/site-packages" -name '*.pyd' | head -5
du -sh "$OUT"
echo "OK: sweph/python ready"
