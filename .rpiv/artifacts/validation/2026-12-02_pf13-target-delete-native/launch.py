"""Prepare and launch only a fresh synthetic PF13 target-delete vault."""
import hashlib
import json
import os
import shutil
import socket
import subprocess
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent
assert ROOT.parent == Path(os.environ['TMPDIR']).resolve() and ROOT.name.startswith('pf13-target-delete-')
VAULT = ROOT / 'vault'
CACHE = ROOT.parent / 'pf13-native-20261201'
HOST = CACHE / 'host-current/obsidian-1.15.1-arm64/obsidian'
REPO = Path('/home/hermes/projects/protocol-former')
PORT = 9233
ARCHIVE_SHA = 'acc219e57e2630c4936e7655126572b62167ea02c2e66f8c25c948ad072b4e70'
ASSETS = {'main.js': 'd1ec77ec4fd8658c0a0348946c2aa3cb011c49790851c968e4915fde534b0429', 'styles.css': '274e0dc26b92f74204b36895c0469c729e7c62b5c5bed49a97073671d55cad37', 'manifest.json': '1ed10771a98db178a29054633054288437a4b8475a1f05a87188c10adba4d2ac'}

def dump(path, obj):
    with path.open('x') as out:
        out.write(json.dumps(obj, indent=2, ensure_ascii=False) + '\n')

assert hashlib.sha256((CACHE / 'obsidian-1.15.1-arm64.tar.gz').read_bytes()).hexdigest() == ARCHIVE_SHA
with socket.socket() as sock:
    sock.bind(('127.0.0.1', PORT))
for folder in ('home', 'config/obsidian', 'cache', 'vault/.obsidian/plugins/radiprotocol'):
    (ROOT / folder).mkdir(parents=True, exist_ok=False)
plugin = VAULT / '.obsidian/plugins/radiprotocol'
for name, digest in ASSETS.items():
    source = REPO / name
    assert hashlib.sha256(source.read_bytes()).hexdigest() == digest, name
    shutil.copyfile(source, plugin / name)
    assert source.read_bytes() == (plugin / name).read_bytes(), name
dump(ROOT / 'config/obsidian/obsidian.json', {'vaults': {'pf13-storage': {'path': str(VAULT), 'ts': int(time.time()*1000), 'open': True}}, 'updateDisabled': True})
dump(VAULT / '.obsidian/app.json', {'settingsPopoutWindow': False})
dump(VAULT / '.obsidian/core-plugins.json', [])
dump(VAULT / '.obsidian/community-plugins.json', [])
dump(plugin / 'data.json', {'protocolFolderPath': 'Protocols', 'snippetFolderPath': 'Snippets', 'locale': 'en', 'libraryRegistryUrl': 'http://127.0.0.1:1', 'textExpansionEnabled': False, 'textExpansionPhrases': []})
(VAULT / 'Synthetic.md').write_text('Synthetic PF13 storage fixture only.\n')
rfd, wfd = os.pipe()
with (ROOT / 'xvfb.log').open('x') as xlog, (ROOT / 'obsidian.log').open('x') as log:
    x = subprocess.Popen(['Xvfb', '-displayfd', str(wfd), '-screen', '0', '1280x900x24', '-nolisten', 'tcp'], pass_fds=(wfd,), stdout=xlog, stderr=subprocess.STDOUT)
    os.close(wfd)
    proc = None
    try:
        display = os.read(rfd, 100).decode().strip()
        os.close(rfd)
        assert display.isdigit(), display
        env = {**os.environ, 'HOME': str(ROOT/'home'), 'XDG_CONFIG_HOME': str(ROOT/'config'), 'XDG_CACHE_HOME': str(ROOT/'cache'), 'DISPLAY': ':'+display}
        args = [str(HOST), '--user-data-dir='+str(ROOT/'config/obsidian'), '--remote-debugging-address=127.0.0.1', f'--remote-debugging-port={PORT}', '--disable-gpu', '--no-first-run', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost']
        proc = subprocess.Popen(args, env=env, stdout=log, stderr=subprocess.STDOUT)
        dump(ROOT/'launch.json', {'vault': str(VAULT), 'pid': proc.pid, 'xvfbPid': x.pid, 'display': display, 'archiveSha256': ARCHIVE_SHA, 'assets': ASSETS, 'args': args})
        print('Synthetic Obsidian PID', proc.pid, 'display', display, flush=True)
        code = proc.wait()
        dump(ROOT/'host-exit.json', {'hostExit': code})
    finally:
        if proc is not None and proc.poll() is None:
            proc.terminate()
            proc.wait(timeout=20)
        x.terminate()
        x.wait(timeout=20)
raise SystemExit(code)
