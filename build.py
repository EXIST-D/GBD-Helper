"""Build the one-click bookmark, offline example, and Chrome/Edge content script."""
from html import escape
import json
import os
import subprocess
from pathlib import Path
from shutil import copyfile
from urllib.parse import quote
from zipfile import ZipFile, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parent
SRC = ROOT / 'src'
OUT = ROOT / 'extension'
OUT.mkdir(exist_ok=True)


def source(name):
    return (SRC / name).read_text(encoding='utf-8-sig').strip()


def quoted(s):
    return json.dumps(s, ensure_ascii=False).replace('</', r'<\/')


manifest = json.loads(source('manifest.json'))


def template(name):
    return (source(name).replace('SHARED_THEME', source('theme.css'))
            .replace('SHARED_CONTROLS', source('controls.html'))
            .replace('AUTHOR_LINK', source('author.html'))
            .replace('AUTHOR_NAME', escape(manifest['author']))
            .replace('AUTHOR_URL', escape(manifest['homepage_url']))
            .replace('VERSION_TEXT', manifest['version'])
            .replace('APP_MARK', source('mark.svg')))


app = (source('assistant.js')
       .replace('PANEL_HTML', quoted(template('panel.html')))
       .replace('FILTER_CODE', source('filters.js'))
       .replace('GROUP_CODE', source('groups.js'))
       .replace('PLAN_CODE', source('plan.js'))
       .replace('LANGUAGE_CODE', source('language.js'))
       .replace('ARCHIVE_CODE', source('archive.js'))
       .replace('BATCH_CODE', source('resume.js')+'\n'+source('batch.js'))
       .replace('UI_CODE', source('tree.js')+'\n'+source('ui.js')))
assets = ['manifest.json', 'popup.js', 'worker.js', *manifest['icons'].values()]
for asset in assets:
    copyfile(SRC / asset, OUT / asset)
copyfile(ROOT / 'LICENSE', OUT / 'LICENSE.txt')
(OUT / 'popup.html').write_text(template('popup.html'), encoding='utf8')
(OUT / 'helper.js').write_text(app.replace('const extension = false;', 'const extension = true;'), encoding='utf8')
demo = app.replace('const demo = false;', 'const demo = true;')
# An explicit override wins. Local development never requires an external scratch directory.
local_terser = ROOT / '开发环境' / 'node_modules' / 'terser' / 'bin' / 'terser'
terser = os.getenv('GBD_TERSER') or (str(local_terser) if local_terser.is_file() else None)
bookmark=app
if terser:
    bookmark=subprocess.run(['node', terser, '-c', '-m'],
                            input=app.encode(),capture_output=True,check=True).stdout.decode()
url = 'javascript:' + quote(bookmark, safe="!$&'()*+,-./:;=@_~")
zh = app.replace("const initialLanguage = 'en';","const initialLanguage = 'zh';")
if terser:
    zh = subprocess.run(['node', terser, '-c', '-m'],
                        input=zh.encode(),capture_output=True,check=True).stdout.decode()
zh_url = 'javascript:' + quote(zh, safe="!$&'()*+,-./:;=@_~")
html = (template('start.html')
        .replace('BOOKMARK_CODE', quoted(url))
        .replace('ZH_BUTTON_CODE', quoted(zh_url))
        .replace('SETUP_DEMO', source('demo.js'))
        .replace('DEMO_CODE', demo))
guide = ROOT / '打开使用.html'
guide.write_text(html, encoding='utf8')
# Reuse a single allowlist for the standalone extension and the full bundle.
extension_files = [OUT / name for name in (*assets, 'popup.html', 'helper.js', 'LICENSE.txt')]
standalone = ROOT / f"GBD-Helper-extension-{manifest['version']}.zip"
with ZipFile(standalone, 'w', compression=ZIP_DEFLATED, compresslevel=9) as package:
    for file in extension_files:
        package.write(file, 'extension/' + file.name)
print(f'{standalone.name}: {len(extension_files)} files.')

# Only distribute explicitly listed files. Local downloads and browser test data stay private.
files = [guide, ROOT/'README.md', ROOT/'工具说明.txt', ROOT/'build.py',
         ROOT/'LICENSE', ROOT/'docs'/'guide.md',
         ROOT/'docs'/'images'/'filters.png', ROOT/'docs'/'images'/'locations.png',
         *(ROOT/'开发环境'/name for name in ('requirements.txt','package.json','package-lock.json')), *sorted((ROOT/'tests').glob('*.py')),
         *sorted(SRC.glob('*.*')), *extension_files]
with ZipFile(ROOT/'GBD-Helper.zip', 'w', compression=ZIP_DEFLATED) as package:
    for file in files:
        package.write(file, 'GBD-Helper/'+file.relative_to(ROOT).as_posix())
print(f'Bookmark: {len(url)} chars. Packaged {len(files)} files.')
