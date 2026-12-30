"""Small local server for start-local.bat, only reachable from this computer.

Python has one built in, but on some Windows computers that one sends .js files with the wrong type, and then
the browser refuses to run them. This one also keeps the browser from showing old versions of changed files.
"""
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8123


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2"}

    def __init__(self, *args, **options):
        super().__init__(*args, directory=str(ROOT), **options)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
