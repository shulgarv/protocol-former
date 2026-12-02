"""Launch only the isolated synthetic Obsidian 1.15.1 host, no plugin."""
import hashlib
import json
import os
import signal
import socket
import subprocess
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CACHE = ROOT.parent / 'pf13-native-20261201'
HOST = CACHE / 'host-current/obsidian-1.15.1-arm64/obsidian'
ARCHIVE = CACHE / 'obsidian-1.15.1-arm64.tar.gz'
EXPECTED = 'acc219e57e2630c4936e7655126572b62167ea02c2e66f8c25c948ad072b4e70'
assert hashlib.sha256(ARCHIVE.read_bytes()).hexdigest() == EXPECTED
with socket.socket() as sock:
    sock.bind(('127.0.0.1', 9233))
for name in ['home', 'config/obsidian', 'cache', 'vault/.obsidian']:
    (ROOT / name).mkdir(parents=True, exist_ok=True)
config = ROOT / 'config/obsidian/obsidian.json'
assert not config.exists(), 'Refuse reused profile'
config.write_text(json.dumps({'vaults': {'pf13-toggle': {'path': str(ROOT / 'vault'), 'ts': int(time.time()*1000), 'open': True}}, 'updateDisabled': True}))
(ROOT / 'vault/.obsidian/app.json').write_text(json.dumps({'settingsPopoutWindow': False}))
(ROOT / 'vault/.obsidian/core-plugins.json').write_text('[]')
(ROOT / 'vault/.obsidian/community-plugins.json').write_text('[]')
(ROOT / 'vault/Synthetic.md').write_text('Synthetic ToggleComponent diagnosis only.\n')
rfd, wfd = os.pipe()
xlog = (ROOT / 'xvfb.log').open('w')
x = subprocess.Popen(['Xvfb', '-displayfd', str(wfd), '-screen', '0', '1280x900x24', '-nolisten', 'tcp'], pass_fds=(wfd,), stdout=xlog, stderr=subprocess.STDOUT)
os.close(wfd)
display = os.read(rfd, 100).decode().strip()
os.close(rfd)
assert display.isdigit(), display
env = {**os.environ, 'HOME': str(ROOT/'home'), 'XDG_CONFIG_HOME': str(ROOT/'config'), 'XDG_CACHE_HOME': str(ROOT/'cache'), 'DISPLAY': ':'+display}
args = [str(HOST), '--user-data-dir='+str(ROOT/'config/obsidian'), '--remote-debugging-address=127.0.0.1', '--remote-debugging-port=9233', '--disable-gpu', '--no-first-run', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost']
log = (ROOT/'obsidian.log').open('w')
p = None
try:
    p = subprocess.Popen(args, env=env, stdout=log, stderr=subprocess.STDOUT)
    (ROOT/'launch.json').write_text(json.dumps({'root': str(ROOT), 'pid': p.pid, 'xvfbPid': x.pid, 'display': display, 'archiveSha256': EXPECTED, 'args': args}, indent=2)+'\n')
    print('Synthetic host started', p.pid, 'display', display, flush=True)
    code = p.wait()
    print('Synthetic host exit', code, flush=True)
    (ROOT/'exit.json').write_text(json.dumps({'hostExit': code})+'\n')
finally:
    if p is not None and p.poll() is None:
        p.terminate()
        p.wait(timeout=20)
    x.terminate()
    x.wait(timeout=20)
    log.close()
    xlog.close()
