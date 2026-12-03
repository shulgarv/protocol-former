"""Scratch-only Orca, X11/AT-SPI, Speech Dispatcher and PCM capture."""
import ast
import contextlib
import json
import os
import re
import secrets
import select
import struct
import subprocess as sp
import sys
import time
import wave
from array import array
from datetime import datetime
from pathlib import Path


class Reader:
    def __init__(self, sdk, root):
        self.sdk, self.root = sdk.resolve(), root.resolve()
        assert self.sdk.is_dir() and self.root.is_dir() and not any(self.root.iterdir())
        self.stack = contextlib.ExitStack()
        self.children = {}
        self.status = {}
        lib = self.sdk/'usr/lib/aarch64-linux-gnu'
        self.bin = self.sdk/'usr/bin'
        self.debug = self.root/'orca.debug'
        self.env = dict(PATH=f'{self.bin}:/usr/bin:/bin', LANG='C.UTF-8', LC_ALL='C.UTF-8',
                        LD_LIBRARY_PATH=f'{lib}:{lib}/pulseaudio',
                        PYTHONPATH=str(self.sdk/'usr/lib/python3/dist-packages'),
                        GI_TYPELIB_PATH=str(lib/'girepository-1.0'),
                        ESPEAK_DATA_PATH=str(lib), SPEECHD_PLUGIN_DIR=str(lib/'speech-dispatcher'),
                        GDK_BACKEND='x11', GTK_A11Y='always', ATSPI_USE_LEGACY_DEVICE='1',
                        GSETTINGS_BACKEND='memory', PULSE_RUNTIME_PATH=str(self.root/'pulse'),
                        PULSE_STATE_PATH=str(self.root/'pulse-state'),
                        PULSE_SERVER='unix:'+str(self.root/'pulse.sock'),
                        SPEECHD_ADDRESS='unix_socket:'+str(self.root/'speech.sock'))
        for key, name in (('HOME','home'), ('XDG_CONFIG_HOME','config'), ('XDG_CACHE_HOME','cache'),
                          ('XDG_DATA_HOME','data'), ('XDG_RUNTIME_DIR','run'), ('TMPDIR','tmp')):
            p = self.root/name
            p.mkdir(mode=0o700)
            self.env[key] = str(p)
        self.env['XDG_DATA_DIRS'] = '/usr/local/share:/usr/share'
        self.env['AT_SPI_BUS_ADDRESS'] = f'unix:path={self.root}/atspi.sock'
        self.env['DBUS_SESSION_BUS_ADDRESS'] = f'unix:path={self.root}/session.sock'
        assert len(str(self.root/'session.sock').encode()) < 108

    @staticmethod
    def stop(p):
        if p.poll() is None:
            p.terminate()
            try:
                p.wait(timeout=5)
            except sp.TimeoutExpired:
                p.kill()
                p.wait(timeout=5)

    def __enter__(self):
        self.stack.__enter__()
        return self

    def __exit__(self, *exc):
        try:
            return self.stack.__exit__(*exc)
        finally:
            for k, p in self.children.items():
                self.status[k] = {'pid': p.pid, 'exit': p.poll()}
            leaks = []
            for path in Path('/proc').glob('[0-9]*/cmdline'):
                try:
                    args = path.read_bytes().split(b'\0')
                except (FileNotFoundError, ProcessLookupError, PermissionError):
                    continue
                if Path(os.fsdecode(args[0])).name not in {'dbus-daemon','obsidian','chrome_crashpad_handler','sd_espeak-ng','sd_dummy'}:
                    continue
                if any(os.fsencode(str(self.root)+'/') in a for a in args[1:]):
                    leaks.append(int(path.parent.name))
            (self.root/'process-exits.json').write_text(json.dumps(dict(processes=self.status, scopedDescendants=leaks), indent=2)+'\n')
            assert all(p.poll() is not None for p in self.children.values()) and not leaks, (self.status,leaks)

    def launch(self, name, args, *, env=None, pass_fds=(), stdout=None):
        assert name not in self.children, name
        if stdout is None:
            stdout = self.stack.enter_context((self.root/(name+'.log')).open('xb'))
        p = sp.Popen([str(x) for x in args], env=self.env if env is None else env,
                     stdin=sp.DEVNULL, stdout=stdout, stderr=sp.STDOUT, pass_fds=pass_fds)
        self.children[name] = p
        self.stack.callback(self.stop, p)
        return p

    def call(self, *args, **kw):
        return sp.check_output([str(x) for x in args], env=self.env, text=True, timeout=8, **kw)

    def wait(self, name, condition, timeout=12):
        start = time.monotonic()
        while time.monotonic()-start < timeout:
            stopped = {k:p.returncode for k,p in self.children.items() if p.poll() is not None}
            assert not stopped, (name, stopped)
            if value := condition():
                return value
            time.sleep(.10)
        raise TimeoutError(name)

    def start(self):
        # Single wildcard cookie in this private Xauthority only; no TCP listener.
        auth = self.root/'Xauthority'
        fields = (b'', b'', b'MIT-MAGIC-COOKIE-1', secrets.token_bytes(16))
        auth.write_bytes(struct.pack('!H', 0xffff)+b''.join(struct.pack('!H',len(b))+b for b in fields))
        auth.chmod(0o600)
        self.env['XAUTHORITY'] = str(auth)
        rfd,wfd = os.pipe()
        try:
            self.launch('xvfb', ['/usr/bin/Xvfb','-displayfd',str(wfd),'-screen','0','1280x900x24','-nolisten','tcp','-auth',auth], pass_fds=(wfd,))
            assert select.select([rfd], [], [], 10)[0], 'No private X display'
            display = os.read(rfd, 100).decode().strip()
            assert display.isdecimal(), display
        finally:
            os.close(rfd)
            os.close(wfd)
        self.env['DISPLAY'] = ':'+display
        self.launch('session', ['/usr/bin/dbus-daemon','--session','--nofork','--address='+self.env['DBUS_SESSION_BUS_ADDRESS']])
        self.wait('session bus', (self.root/'session.sock').is_socket)
        template = (self.sdk/'usr/share/defaults/at-spi2/accessibility.conf').read_text()
        config = self.root/'atspi.conf'
        clean = re.sub(r'<servicedir>[^<]*</servicedir>', '', template)
        config.write_text(clean.replace('unix:dir=/tmp',self.env['AT_SPI_BUS_ADDRESS']))
        self.launch('launcher', ['/usr/bin/bwrap','--unshare-pid','--ro-bind','/','/','--dev','/dev','--proc','/proc','--tmpfs','/usr/share',
                                 '--ro-bind','/usr/share/glib-2.0','/usr/share/glib-2.0',
                                 '--ro-bind','/usr/share/dbus-1','/usr/share/dbus-1',
                                 '--dir','/usr/share/defaults/at-spi2',
                                 '--ro-bind',config,'/usr/share/defaults/at-spi2/accessibility.conf',
                                 '--bind',self.root,self.root,'--die-with-parent','--',
                                 self.sdk/'usr/libexec/at-spi-bus-launcher','--launch-immediately','--a11y=1','--screen-reader=1'])
        def real_atspi_address():
            args = ['/usr/bin/gdbus','call','--session','--dest','org.a11y.Bus','--object-path','/org/a11y/bus','--method','org.a11y.Bus.GetAddress']
            x = sp.run(args,env=self.env,stdout=sp.PIPE,stderr=sp.DEVNULL,text=True,timeout=2)
            if x.returncode==0:
                address, = ast.literal_eval(x.stdout.strip())
                assert address.startswith(f'unix:path={self.root}/'), address
                return address
            return None
        self.env['AT_SPI_BUS_ADDRESS'] = self.wait('stock AT-SPI bus launcher',real_atspi_address)
        self.launch('registry', [self.sdk/'usr/libexec/at-spi2-registryd'])
        self.launch('wm', ['/usr/bin/openbox'])
        pulse_modules, = (self.sdk/'usr/lib').glob('pulse-*/modules')
        self.env['LD_LIBRARY_PATH'] += ':'+str(pulse_modules)
        pulse_client = self.root/'pulse-client.conf'
        pulse_client.write_text('autospawn = no\n')
        self.env['PULSE_CLIENTCONFIG'] = str(pulse_client)
        self.launch('pulse', [self.bin/'pulseaudio', '-n', '--daemonize=no', '--realtime=no', '--high-priority=no', '--disable-shm=yes', '--exit-idle-time=-1', '-p', pulse_modules,
                              '--load=module-null-sink sink_name=pf13 rate=22050 channels=1',
                              '--load=module-native-protocol-unix socket='+str(self.root/'pulse.sock')+' auth-anonymous=1'])
        self.wait('private Pulse socket', (self.root/'pulse.sock').is_socket)
        self.env['PULSE_SINK'] = 'pf13'
        info = self.call(self.bin/'pactl','info')
        assert self.env['PULSE_SERVER'] in info and 'Default Sink: pf13' in info, info
        (self.root/'pulse-info.txt').write_text(info)
        sd = self.root/'speech-config'
        (sd/'modules').mkdir(parents=True)
        (sd/'speechd.conf').write_text('''AudioOutputMethod "pulse"
AudioPulseDevice "pf13"
DefaultLanguage "en"
DefaultModule espeak-ng
AddModule "espeak-ng" "sd_espeak-ng" "espeak-ng.conf"
''')
        (sd/'modules/espeak-ng.conf').write_text((self.sdk/'etc/speech-dispatcher/modules/espeak-ng.conf').read_text())
        logs = self.root/'speech-logs'
        logs.mkdir()
        self.launch('speech', [self.bin/'speech-dispatcher','--run-single','--timeout=0','--socket-path='+str(self.root/'speech.sock'), '--log-level=3','--log-dir='+str(logs), '--config-dir='+str(sd), '--module-dir='+str(self.sdk/'usr/lib/speech-dispatcher-modules')])
        self.wait('Speech Dispatcher', (self.root/'speech.sock').is_socket)
        self.launch('orca', [self.bin/'orca','--enable=speech','--disable=braille','--debug-file',self.debug])
        self.wait('Orca debug', self.debug.is_file)
        (self.root/'versions.txt').write_text(''.join(self.call(self.bin/x, '--version') for x in ('orca','speech-dispatcher','pulseaudio')))

    def activate(self, title):
        ids = self.call(self.bin/'xdotool','search','--onlyvisible','--name',title).splitlines()
        assert len(ids)==1, ids
        self.call(self.bin/'xdotool','windowactivate','--sync',ids[0])
        assert self.call(self.bin/'xdotool','getactivewindow').strip() == ids[0]

    def key(self, *keys):
        self.call(self.bin/'xdotool','key','--clearmodifiers',*keys)

    def capture(self, case, action, seconds=3):
        """One action window; retain actual waveform and unmodified Orca debug slice."""
        raw_path, wav_path = (self.root/f'{case}.{ext}' for ext in ('pcm','wav'))
        with raw_path.open('xb') as raw, (self.root/f'{case}.rec.log').open('xb') as log:
            p = sp.Popen([str(self.bin/'pacat'),'--record','--raw','--device=pf13.monitor','--rate=22050','--format=s16le','--channels=1','--latency-msec=35'], env=self.env, stdout=raw, stderr=log)
            try:
                time.sleep(.32)
                assert p.poll() is None, (case,p.returncode)
                start = datetime.now().time()
                action()
                time.sleep(seconds)
                end = datetime.now().time()
            finally:
                self.stop(p)
        data = raw_path.read_bytes()
        assert len(data)%2 == 0 and len(data) > 40000, (case,len(data))
        with wav_path.open('xb') as f, wave.open(f,'wb') as w:
            w.setparams((1,2,22050,0,'NONE','not compressed'))
            w.writeframes(data)
        assert end > start, 'Capture unexpectedly crossed midnight'
        speech_process = self.children['orca']
        assert speech_process.poll() is None, speech_process.returncode
        values = array('h',data)
        if sys.byteorder != 'little':
            values.byteswap()
        return dict(case=case, start=start.isoformat(timespec='microseconds'), end=end.isoformat(timespec='microseconds'),
                    frames=len(values), peak=max(abs(s) for s in values),
                    voicedFrames=sum(abs(s)>100 for s in values))

    def finalized_speech(self, rows):
        # Orca's debug FILE is buffered. A live read can omit the last utterance
        # while its audio is already playing. SIGTERM is handled by Orca and
        # exits 0; read the flushed log once, then apply recorded time windows.
        proc = self.children['orca']
        assert proc.poll() is None, proc.returncode
        self.stop(proc)
        assert proc.returncode == 0, proc.returncode
        lines = [line for line in self.debug.read_text(errors='replace').splitlines()
                 if re.match(r'^\d\d:\d\d:\d\d\.\d{6} - SPEECH OUTPUT: ',line)]
        for row in rows:
            row['speech'] = [line for line in lines if row['start'] <= line[:15] <= row['end']]
        return rows


def control(reader):
    gtk = '''import gi
gi.require_version('Gtk','3.0')
from gi.repository import Gtk
w = Gtk.Window(title='PF13 screen reader control')
w.set_default_size(360,120)
b = Gtk.Box(orientation=Gtk.Orientation.VERTICAL)
a = Gtk.Button(label='Control starting point')
c = Gtk.Button(label='Calibration beacon')
b.pack_start(a,True,True,0)
b.pack_start(c,True,True,0)
w.add(b)
w.show_all()
a.grab_focus()
w.connect('destroy',Gtk.main_quit)
Gtk.main()
'''
    gtk_process = reader.launch('control', ['/usr/bin/python3','-c',gtk])
    time.sleep(2)
    reader.activate('^PF13 screen reader control$')
    time.sleep(4)
    idle = reader.capture('idle', lambda:None, seconds=2)
    result = reader.capture('calibration', lambda:reader.key('Tab'), seconds=4)
    reader.stop(gtk_process)
    reader.finalized_speech([idle,result])
    print(json.dumps([idle,result],ensure_ascii=False),flush=True)
    assert idle['peak']==0 and not idle['speech'],idle
    assert result['peak']>100 and result['voicedFrames']>1000 and any('Calibration beacon button.' in x for x in result['speech']),result
    (reader.root/'calibration.json').write_text(json.dumps([idle,result],indent=2)+'\n')


if __name__ == '__main__':
    with Reader(*map(Path,sys.argv[1:])) as reader:
        reader.start()
        control(reader)
