#!/usr/bin/env python3
"""Build both release zips.

The root index.html stays the GitHub Pages / Telegram / itch.io / Kongregate build:
it does not load the Y8 SDK. This script writes:

- dist/deadspan-outpost-web.zip — that ads-off build, index.html at the zip root
- dist/y8/ and dist/deadspan-outpost-y8.zip — the same files plus the Y8 SDK
"""
import shutil
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'dist' / 'y8'
WEB = ROOT / 'dist' / 'web'
ZIP = ROOT / 'dist' / 'deadspan-outpost-y8.zip'
WEB_ZIP = ROOT / 'dist' / 'deadspan-outpost-web.zip'
SDK = 'https://cdn.y8.com/minimal-sdk/2-0/y8.min.js'
SKIP_DIRS = {'store', 'telegram'}


def copy_game(dest):
    if dest.exists():
        shutil.rmtree(dest)
    dest.mkdir(parents=True)
    for name in ('index.html', 'style.css', 'privacy.html', 'credits.html', 'CREDITS.md', '.nojekyll'):
        shutil.copy2(ROOT / name, dest / name)
    shutil.copytree(ROOT / 'js', dest / 'js')
    (dest / 'assets').mkdir()
    for src in (ROOT / 'assets').iterdir():
        if src.name in SKIP_DIRS:
            continue
        target = dest / 'assets' / src.name
        if src.is_dir():
            shutil.copytree(src, target)
        else:
            shutil.copy2(src, target)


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


def make_zip(src, dest):
    if dest.exists():
        dest.unlink()
    with zipfile.ZipFile(dest, 'w', compression=zipfile.ZIP_DEFLATED) as zf:
        for path in sorted(src.rglob('*')):
            if path.is_file():
                zf.write(path, path.relative_to(src).as_posix())
    with zipfile.ZipFile(dest) as zf:
        names = zf.namelist()
        if 'index.html' not in names:
            raise SystemExit(f'{dest.name} is missing index.html at the root')
        if any(n.startswith('/') or n.startswith('y8/') or n.startswith('dist/') or n.startswith('web/') for n in names):
            raise SystemExit(f'{dest.name} paths are not rooted at index.html')
        html = zf.read('index.html').decode('utf-8')
    return names, html


if __name__ == '__main__':
    copy_game(WEB)
    web_names, web_html = make_zip(WEB, WEB_ZIP)
    if 'y8.min.js' in web_html or 'window.PORTAL' in web_html:
        raise SystemExit('web zip picked up a Y8 reference')
    print(f'wrote {WEB_ZIP} ({WEB_ZIP.stat().st_size} bytes, {len(web_names)} files)')

    copy_game(OUT)
    inject_sdk()
    y8_names, y8_html = make_zip(OUT, ZIP)
    if y8_html.count('y8.min.js') != 1 or y8_html.count("window.PORTAL='y8'") != 1:
        raise SystemExit('Y8 zip is missing the SDK snippet')
    print(f'wrote {OUT}')
    print(f'wrote {ZIP} ({ZIP.stat().st_size} bytes, {len(y8_names)} files)')
