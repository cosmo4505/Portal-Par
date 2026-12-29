#!/bin/sh
# Makes dist/portal-par-poki.zip, ready to upload to Poki. The game itself needs no build.
set -e
cd "$(dirname "$0")/.."
OUT=dist/poki
rm -rf "$OUT" dist/portal-par-poki.zip
mkdir -p "$OUT"
cp -R index.html icon.svg css js levels "$OUT/"
find "$OUT" -name .DS_Store -delete
python3 - "$OUT" <<'PY'
import glob, os, re, sys
out = sys.argv[1]
def swap(path, pattern, replacement):
    text = open(path).read()
    text, count = re.subn(pattern, lambda m: replacement, text)
    if count != 1: sys.exit(f'{path}: expected one match for {pattern!r}, found {count}')
    open(path, 'w').write(text)
page = os.path.join(out, 'index.html')
modules = sorted(os.path.relpath(f, out) for f in glob.glob(out + '/js/*.js'))
data = sorted(os.path.relpath(f, out) for f in glob.glob(out + '/levels/*.json'))
# Fetch everything at once instead of one file discovering the next.
early = [f'  <link rel="modulepreload" href="./{f}">' for f in modules]
early += [f'  <link rel="preload" as="fetch" crossorigin href="./{f}">' for f in data]
swap(page, r'<html lang="en">', '<html lang="en" class="poki">')
swap(page, r'</head>', '\n'.join(['  <script src="https://game-cdn.poki.com/scripts/v2/poki-sdk.js"></script>', *early, '</head>']).lstrip())
swap(page, r'\n *<label id="dev".*</label>', '')
swap(os.path.join(out, 'js/config.js'), r'export const DEV = .*', 'export const DEV = false;')
PY
(cd "$OUT" && zip -qr ../portal-par-poki.zip .)
echo "dist/portal-par-poki.zip: $(($(wc -c < dist/portal-par-poki.zip) / 1024)) KB"
