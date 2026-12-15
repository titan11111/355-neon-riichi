#!/usr/bin/env python3
"""NEON RIICHI build: src/* + build/assets/* -> dist/index.html (1ファイルで動く版)"""
import base64, json, os, glob
ROOT = os.path.dirname(os.path.abspath(__file__))
src = lambda f: open(os.path.join(ROOT, 'src', f), encoding='utf-8').read()

assets = {'chars': {}, 'voices': {}}
for f in sorted(glob.glob(os.path.join(ROOT, 'build/assets/chars/*.webp'))):
    assets['chars'][os.path.basename(f)[:-5]] = 'data:image/webp;base64,' + base64.b64encode(open(f, 'rb').read()).decode()
for f in sorted(glob.glob(os.path.join(ROOT, 'build/assets/voices/*.mp3'))):
    assets['voices'][os.path.basename(f)[:-4]] = 'data:audio/mpeg;base64,' + base64.b64encode(open(f, 'rb').read()).decode()

html = src('index.template.html')
for key, val in [('/*__CSS__*/', src('style.css')),
                 ('/*__ASSETS__*/', 'window.NEON_ASSETS=' + json.dumps(assets) + ';'),
                 ('/*__RULES__*/', src('rules.js')), ('/*__GAME__*/', src('game.js')),
                 ('/*__AI__*/', src('ai.js')), ('/*__MODES__*/', src('modes.js')), ('/*__EXTRAS__*/', src('extras.js')), ('/*__UI__*/', src('ui.js'))]:
    assert key in html, key
    html = html.replace(key, val.replace('</script>', '<\\/script>'))
os.makedirs(os.path.join(ROOT, 'dist'), exist_ok=True)
out = os.path.join(ROOT, 'dist', 'index.html')
open(out, 'w', encoding='utf-8').write(html)
import shutil
for f in ('fc-ios-controller.js', 'fc-ios-controller.css'):
    shutil.copy(os.path.join(ROOT, 'vendor', f), os.path.join(ROOT, 'dist', f))
print(out, f'{len(html)/1024:.0f} KB', len(assets['chars']), 'chars', len(assets['voices']), 'voices')
