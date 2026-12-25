#!/usr/bin/env python3
"""
Builds standalone self-contained index.html from modular src/ files
while preserving the embedded Babylon/Havok/GLB/Texture vendor block.
"""
import glob
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC_DIR = os.path.join(ROOT, 'src')
INDEX_PATH = os.path.join(ROOT, 'index.html')

def extract_vendor_block(html_text):
    m = re.search(r'<!-- NEON_VENDOR_START -->\n(.*?)\n<!-- NEON_VENDOR_END -->', html_text, re.DOTALL)
    if m:
        return m.group(1)

    # First-time extraction from original index.html (lines 210..312)
    lines = html_text.splitlines(True)
    start_idx = None
    end_idx = None
    for idx, line in enumerate(lines):
        if start_idx is None and line.strip() == '<script>' and idx + 1 < len(lines) and 'babylonjs' in lines[idx + 1][:200]:
            start_idx = idx
        if start_idx is not None and idx > start_idx and '<script src="carmodel.js">' in line:
            end_idx = idx
            break
    if start_idx is None or end_idx is None:
        raise RuntimeError('Could not locate vendor script block in index.html')
    return ''.join(lines[start_idx:end_idx]).rstrip('\n')

def main():
    with open(INDEX_PATH, 'r', encoding='utf-8', errors='replace') as f:
        orig_html = f.read()

    vendor_block = extract_vendor_block(orig_html)

    with open(os.path.join(SRC_DIR, 'styles.css'), 'r', encoding='utf-8') as f:
        css = f.read()

    with open(os.path.join(SRC_DIR, 'ui.html'), 'r', encoding='utf-8') as f:
        ui_html = f.read()

    js_files = sorted(glob.glob(os.path.join(SRC_DIR, '*.js')))
    js_parts = []
    for path in js_files:
        with open(path, 'r', encoding='utf-8') as f:
            js_parts.append(f.read())
    game_js = '\n\n'.join(js_parts)

    out = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<link rel="icon" href="data:,">
<title>Neon Santos — Open World Mobile</title>
<style>
{css}
</style>
</head>
<body>
{ui_html}
<!-- NEON_VENDOR_START -->
{vendor_block}
<!-- NEON_VENDOR_END -->
<script>
{game_js}
</script>
</body>
</html>
"""
    with open(INDEX_PATH, 'w', encoding='utf-8') as f:
        f.write(out)

    print(f'Built {INDEX_PATH} ({len(out):,} bytes) from {len(js_files)} modules.')

if __name__ == '__main__':
    main()
