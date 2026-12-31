#!/usr/bin/env python3
"""Render every Mermaid diagram in docs/ to img/. Needs Node.js.

Usage: python3 img/render.py (on Windows: py img/render.py) [extra mmdc arguments, e.g. -p puppeteer.json]
Set MMDC to use an installed mermaid-cli instead of downloading it through npx.
"""
import os, re, shlex, shutil, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

IMG = Path(__file__).resolve().parent
DOCS = IMG.parent / "docs"
# One name per diagram, in the order they appear in each document.
NAMES = {
    "01-system-description.md": ["01-system-context"],
    "02-requirements-model.md": [
        "02-use-cases", "03-conceptual-model", "04-order-item-states",
        "05-listing-states", "06-quote-states"],
    "03-design-model.md": [
        "07-architecture", "08-modules", "09-data-sellers-listings",
        "10-data-buying", "11-data-money", "12-checkout-flow", "13-quote-flow"],
    "04-data-model.md": ["14-data-overview"],
}
# Windows paths contain backslashes, which shlex would otherwise drop.
MMDC = [p.strip('"') for p in shlex.split(os.environ.get(
    "MMDC", "npx -y @mermaid-js/mermaid-cli@12.2.0"), posix=os.name != "nt")]
# On Windows npx is npx.cmd, which subprocess only finds by its full path.
if not (found := shutil.which(MMDC[0])):
    sys.exit(f"{MMDC[0]} not found. Install Node.js, or set MMDC to mermaid-cli.")
MMDC[0] = found

def render(job):
    name, code, tmp = job
    src = Path(tmp) / f"{name}.mmd"
    src.write_text(code, encoding="utf-8")
    subprocess.run([*MMDC, "-q", "-i", src, "-o", IMG / f"{name}.png", "-c", IMG / "theme.json",
                    "--size", "2800", "-b", "white", *sys.argv[1:]], check=True)
    print(name)

with tempfile.TemporaryDirectory() as tmp:
    jobs = []
    for doc, names in NAMES.items():
        blocks = re.findall(r"```mermaid\n(.*?)```", (DOCS / doc).read_text(encoding="utf-8"), re.S)
        if len(blocks) != len(names):
            sys.exit(f"{doc}: {len(blocks)} diagrams but {len(names)} names; update NAMES")
        jobs += [(n, b, tmp) for n, b in zip(names, blocks)]
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(render, jobs))
