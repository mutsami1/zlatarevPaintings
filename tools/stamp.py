"""Run this after every change to a css or js file, or to works.js, before the site goes online.

Browsers keep css and js files for a while. Without this, a visitor who came before could get the new page together with
old scripts, which do not fit each other. This gives every file an address that changes whenever its content does
(gallery.css?v=1a2b3c4d), and writes those addresses into index.html. The files themselves stay as they are.
"""
import hashlib
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PAGE = ROOT / "index.html"
IMPORT_MAP = re.compile(r'<script type="importmap">.*?</script>', re.S)
LINKED_FILE = re.compile(r'(href|src)="((?:css|js)/[^"?]+)(?:\?v=\w+)?"')


def address(file):
    """The path of a file, with the fingerprint of its content. Line endings do not count: git may change them."""
    content = (ROOT / file).read_bytes().replace(b"\r\n", b"\n")
    return f"{file}?v={hashlib.sha256(content).hexdigest()[:8]}"


def main():
    scripts = ["works.js", *sorted(path.relative_to(ROOT).as_posix() for path in (ROOT / "js").rglob("*.js"))]
    # tells the browser which address to use when one script imports another
    addresses = {"imports": {f"./{script}": f"./{address(script)}" for script in scripts}}
    import_map = f'<script type="importmap">\n{json.dumps(addresses, indent=2)}\n</script>'

    page = PAGE.read_text("utf-8")
    page, maps = IMPORT_MAP.subn(lambda _: import_map, page)
    if maps != 1:
        raise SystemExit("index.html should have exactly one import map")
    page = LINKED_FILE.sub(lambda link: f'{link[1]}="{address(link[2])}"', page)
    PAGE.write_text(page, "utf-8", newline="\n")
    print(f"index.html now points to the newest version of {len(scripts)} scripts and all css files")


if __name__ == "__main__":
    main()
