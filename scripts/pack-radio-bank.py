"""Pack timed, AI-recorded dry English phrase takes into the offline bank.

Usage: python3 scripts/pack-radio-bank.py /path/to/manifest.json [--war]
Manifest: [{"path":"take.wav","rows":[{"start":0.5,"end":1.9,"text":"Report from Day"}, ...]}, ...]
Requires numpy and FFmpeg. Preserve the original WAV takes outside the repo.
Each recorded 'between A and B' phrase is equivalent in either direction.
"""
import json
import subprocess
import sys
from pathlib import Path

import numpy as np

RATE = 24000
ROOT = Path(__file__).resolve().parents[1]
bank = {}
clips = []
cursor = 0
for take in json.loads(Path(sys.argv[1]).read_text()):
    data = subprocess.check_output([
        'ffmpeg', '-v', 'error', '-i', take['path'], '-ac', '1',
        '-ar', str(RATE), '-f', 'f32le', '-'
    ])
    signal = np.frombuffer(data, dtype='<f4')
    rows = take['rows']
    for i, row in enumerate(rows):
        # Midpoints in the scripted silent gaps keep neighboring words out.
        left = (rows[i-1]['end'] + row['start']) / 2 if i else 0
        right = (row['end'] + rows[i+1]['start']) / 2 if i+1 < len(rows) else len(signal)/RATE
        region = signal[round(left*RATE):round(right*RATE)]
        hop = RATE//100
        windows = region[:len(region)//hop*hop].reshape(-1,hop)
        rms = np.sqrt(np.mean(windows**2, axis=1))
        active = np.flatnonzero(rms > max(0.0018, rms.max()*0.025))
        if not len(active):
            raise ValueError(f"Silence in {row['text']}")
        start = max(0, (active[0]-5)*hop)
        end = min(len(region), (active[-1]+9)*hop)
        clip = region[start:end].copy()
        # Match spoken levels without flattening the performance.
        loud = rms[rms > rms.max()*.10]
        gain = min(.86 / max(abs(clip).max(), .001), .10 / np.sqrt(np.mean(loud**2)))
        clip *= gain
        fade = min(RATE//100, len(clip)//2)
        clip[:fade] *= np.linspace(0,1,fade)
        clip[-fade:] *= np.linspace(1,0,fade)
        phrase = row['text']
        bank[phrase] = [round(cursor/RATE,6), round(len(clip)/RATE,6)]
        if phrase.startswith('between '):
            a,b = phrase[8:].split(' and ')
            bank[f'between {b} and {a}'] = bank[phrase]
        silence = np.zeros(round(RATE*.10),dtype=np.float32)
        clips.extend((clip, silence))
        cursor += len(clip)+len(silence)
        print(f"{phrase}: {left+start/RATE:.2f}–{left+end/RATE:.2f}s, {len(clip)/RATE:.2f}s")
war = '--war' in sys.argv[2:]
outfile = ROOT/('public/assets/notebook/radio-war.mp3' if war else 'public/assets/notebook/radio-voice-neural-v2.mp3')
subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(RATE),'-ac','1','-i','-',
                '-codec:a','libmp3lame','-b:a','48k',str(outfile)],
               input=np.concatenate(clips).astype('<f4').tobytes(),check=True)
(ROOT/('src/lib/radioWarBank.ts' if war else 'src/lib/radioVoiceBank.ts')).write_text(
    '// AI-recorded English voice bank packed by scripts/pack-radio-bank.py; seconds.\n'
    f'export const {"RADIO_WAR_BANK" if war else "RADIO_VOICE_BANK"}: Readonly<Record<string, readonly [number, number]>> = '
    +json.dumps(bank,indent=2)+';\n')
print(f"{len(bank)} mapped phrases, {cursor/RATE:.2f}s")
