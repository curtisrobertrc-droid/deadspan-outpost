#!/usr/bin/env python3
"""Build the Y8 upload.

The root index.html stays the GitHub Pages / Telegram / itch.io / Kongregate build:
it does not load the Y8 SDK. This script copies the game to dist/y8/, injects the
SDK and window.PORTAL = 'y8', and zips it with index.html at the archive root.
"""
import shutil
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'dist' / 'y8'
ZIP = ROOT / 'dist' / 'deadspan-outpost-y8.zip'
SDK = 'https://cdn.y8.com/minimal-sdk/2-0/y8.min.js'
SKIP_DIRS = {'store', 'telegram'}


def copy_game():
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)
    for name in ('index.html', 'style.css', 'privacy.html', 'credits.html', '.nojekyll'):
        shutil.copy2(ROOT / name, OUT / name)
    shutil.copytree(ROOT / 'js', OUT / 'js')
    (OUT / 'assets').mkdir()
    for src in (ROOT / 'assets').iterdir():
        if src.name in SKIP_DIRS:
            continue
        dest = OUT / 'assets' / src.name
        if src.is_dir():
            shutil.copytree(src, dest)
        else:
            shutil.copy2(src, dest)


def inject_sdk():
    html = (OUT / 'index.html').read_text()
    if 'y8.min.js' in html or "window.PORTAL" in html:
        raise SystemExit('refusing to inject: source index.html already mentions Y8')
    snippet = (
        '<head>\n'
        "<script>window.PORTAL='y8';</script>\n"
        f'<script src="{SDK}" async></script>\n'
    )
    if '<head>' not in html:
        raise SystemExit('index.html has no <head>')
    html = html.replace('<head>', snippet, 1)
    (OUT / 'index.html').write_text(html)
    if html.count('y8.min.js') != 1 or html.count("window.PORTAL='y8'") != 1:
        raise SystemExit('SDK snippet did not land once')


def make_zip():
    if ZIP.exists():
        ZIP.unlink()
    with zipfile.ZipFile(ZIP, 'w', compression=zipfile.ZIP_DEFLATED) as zf:
        for path in sorted(OUT.rglob('*')):
            if path.is_file():
                zf.write(path, path.relative_to(OUT).as_posix())
    with zipfile.ZipFile(ZIP) as zf:
        names = zf.namelist()
    if 'index.html' not in names:
        raise SystemExit('zip is missing index.html at the root')
    if any(n.startswith('/') or n.startswith('y8/') or n.startswith('dist/') for n in names):
        raise SystemExit('zip paths are not rooted at index.html')
    print(f'wrote {OUT}')
    print(f'wrote {ZIP} ({ZIP.stat().st_size} bytes, {len(names)} files)')


if __name__ == '__main__':
    copy_game()
    inject_sdk()
    make_zip()
