"""Read-only validation of frozen PF-13 Orca results; does not launch a host."""
import argparse
import hashlib
import io
import json
import re
import struct
import subprocess as sp
import wave
import zipfile
from pathlib import Path


ROOT = Path(__file__).resolve().parent
CASES = {
    'runner-entry': 'Describe synthetic finding entry.',
    'blank-submit': 'Enter a value before submitting.',
    'valid-submit': 'Protocol complete',
    'review-checkbox-label': 'Review synthetic summary check box not checked.',
    'review-checkbox-state': 'checked',
}
SOURCE = 'd4a5e19532147897d92ccdceac2b5e2faa136932'


def digest(data):
    return hashlib.sha256(data).hexdigest()


def rows(raw):
    return [json.loads(line) for line in raw.splitlines() if line.startswith(b'{')]


def confirm_capture(archive, bucket, log, row, expected=None, exact=False):
    start, end = row['start'], row['end']
    assert start < end
    transcript = [line for line in log if re.match(r'^\d\d:\d\d:\d\d\.\d{6} - SPEECH OUTPUT: ',line)
                  and start <= line[:15] <= end]
    assert transcript == row['speech'], row['case']
    with wave.open(io.BytesIO(archive.read(f'{bucket}/{row["case"]}.wav'))) as audio:
        assert (audio.getnchannels(),audio.getsampwidth(),audio.getframerate(),audio.getnframes()) == (1,2,22050,row['frames'])
        samples = [abs(x) for x, in struct.iter_unpack('<h', audio.readframes(audio.getnframes()))]
    assert (max(samples),sum(x>100 for x in samples)) == (row['peak'],row['voicedFrames'])
    if expected is None:
        assert max(samples) == 0 and not transcript
    else:
        utterances = [m.group(1) for line in transcript if (m := re.search(r" - SPEECH OUTPUT: '(.*)' \{",line))]
        assert any((s==expected if exact else expected in s) for s in utterances), (row['case'],utterances)
        assert row['voicedFrames'] > 1000 and row['peak'] > 100


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--git-commit')
    arguments = p.parse_args()
    names = json.loads((ROOT/'MANIFEST.json').read_text())
    assert {q.name for q in ROOT.iterdir() if q.is_file()} == {*names,'MANIFEST.json'}
    for key, entry in sorted(names.items()):
        assert Path(key).name == key
        data = (ROOT/key).read_bytes()
        assert (len(data),digest(data)) == (entry['size'],entry['sha256']), key
    if arguments.git_commit:
        repo = Path(sp.check_output(['git', 'rev-parse', '--show-toplevel'], cwd=ROOT, text=True).strip())
        commit = sp.check_output(['git','rev-parse','--verify',arguments.git_commit+'^{commit}'],cwd=repo,text=True).strip()
        for key in [*names,'MANIFEST.json']:
            path = ROOT/key
            assert sp.check_output(['git','show',f'{commit}:{path.relative_to(repo)}'],cwd=repo) == path.read_bytes(), key

    summary = json.loads((ROOT/'summary.json').read_text())
    cases = rows((ROOT/'cases.jsonl').read_bytes())
    assert summary['cases'] == cases and tuple(r['case'] for r in cases)==tuple(CASES)
    assert all(r['verdict']=='PASS' and r['focus']['windowFocused'] for r in cases)
    limit = json.loads((ROOT/'launch.json').read_text())
    assert limit['source'] == SOURCE and limit['run']=='n.p4wtTJ'
    assert limit['assets'] == {
        'main.js':'ba1ee5fe7e48e0aff4244d316cd563c471e546686555276b1b399263506300b1',
        'styles.css':'274e0dc26b92f74204b36895c0469c729e7c62b5c5bed49a97073671d55cad37',
        'manifest.json':'4f57eff605d8f49c5c68340b4d019fdbd29ceabf2fe0e46901c6a6ba34308755',
    }
    host = json.loads((ROOT/'host.json').read_text())
    assert host['title'].endswith('Obsidian 1.15.1') and host['arch']=='arm64'
    assert host['versions']['electron']=='43.8.9' and host['plugins']==['radiprotocol'] and host['registry']==[]
    assert json.loads((ROOT/'renderer.json').read_text()) == {'errors':[],'httpRequests':[]}
    assert summary['hostExit']==0 and summary['cdpFree'] is True
    assert cases[0]['state']['noteUnchanged'] and cases[1]['state']['noteUnchanged'] and cases[1]['state']['invalid']
    assert cases[1]['state']['alert']==CASES['blank-submit'] and cases[2]['state']['noteAppended']
    assert cases[3]['state']['reviewChecked'] is False and cases[4]['state']['reviewChecked'] is True
    control = json.loads((ROOT/'calibration.json').read_text())
    assert [r['case'] for r in control]==['idle','calibration']
    with zipfile.ZipFile(ROOT/'recordings.zip') as archive:
        tags = archive.namelist()
        assert len(set(tags)) == len(tags) and archive.testzip() is None
        assert rows(archive.read('native/driver.stdout.log')) == cases
        for bucket, check in [('native',cases),('control',control)]:
            exit_data = json.loads(archive.read(f'{bucket}/process-exits.json'))
            assert exit_data['scopedDescendants'] == []
            assert exit_data['processes']['orca']['exit']==0 and exit_data['processes']['pulse']['exit']==0
            assert all(v['exit'] is not None for v in exit_data['processes'].values())
            if bucket == 'native':
                assert exit_data['processes']['obsidian']['exit']==0
            log = archive.read(f'{bucket}/orca.debug').decode(errors='replace').splitlines()
            for row in check:
                case = row['case']
                expected = CASES[case] if bucket=='native' else 'Calibration beacon button.' if case=='calibration' else None
                confirm_capture(archive,bucket,log,row,expected,case=='review-checkbox-state')
        assert archive.read('native/readback-note.txt')==b'Synthetic note before keyboard test.\nSynthetic spoken trial result'
        for file, key in [('readback-note.txt','postQuitNote'),('protocol.json','unchangedProtocol'),('settings.json','unchangedSettings')]:
            assert digest(archive.read('native/'+file))==summary[key]
    print(f'PF-13 Orca evidence verified: {len(names)} files, {len(cases)} native speech windows, {len(control)} GTK control windows')


if __name__ == '__main__':
    main()
