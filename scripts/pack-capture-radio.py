"""Rebuild the war radio bank using complete faction + town reports.

Usage: python3 scripts/pack-capture-radio.py NORTH_FIRST NORTH_SECOND SOUTH_FIRST SOUTH_SECOND
Each WAV has six independent five-second slots (script in CAPTURE_SLOTS).
The existing road clips retain their exact offsets; the obsolete individually
spoken faction/city fragments are removed. Keep original takes outside Git.
"""
import json
import subprocess
import sys
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
RATE = 24000
ASSETS = ROOT / 'public/assets/notebook'
BANK_PATH = ROOT / 'src/lib/radioWarBank.ts'
CAPTURE_SLOTS = ['Benton', 'Mill Creek', 'Wells', 'Hawthorne', 'Cottonwood', 'Fairview',
                 'Alkali', 'Cedar Junction', 'Dunham', 'Marlow', 'Brookfield', 'Garrison']

def decode(path):
    return np.frombuffer(subprocess.check_output([
        'ffmpeg', '-v', 'error', '-i', str(path), '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'
    ]), dtype='<f4')

old = json.loads(BANK_PATH.read_text().split(' = ', 1)[1].strip().rstrip(';'))
bank = {phrase: clip for phrase, clip in old.items() if phrase.startswith('between ')}
# Keep original road recording prefix and exactly the same boundaries.
source = ASSETS / 'radio-war.mp3'
if not source.exists():
    source = ASSETS / 'radio-war-v2.mp3'
road_end = round((max(offset + duration for offset, duration in bank.values()) + .10) * RATE)
clips = [decode(source)[:road_end]]
cursor = road_end
for batch, path in enumerate(sys.argv[1:]):
    faction = 'Northern Union' if batch < 2 else 'Southern Alliance'
    audio = decode(path)
    if len(audio) != 30 * RATE:
        raise ValueError(f'Expected a 30-second take, got {len(audio)/RATE}s')
    hop = RATE // 100
    for slot, city in enumerate(CAPTURE_SLOTS[(batch%2)*6:(batch%2+1)*6]):
        region = audio[slot*5*RATE:(slot+1)*5*RATE]
        rms = np.sqrt(np.mean(region.reshape(-1, hop)**2, axis=1))
        active = np.flatnonzero(rms > max(.002, rms.max() * .025))
        if not len(active) or active[0] < 5 or active[-1] > 410 or active[-1] - active[0] < 150:
            raise ValueError(f'Bad speech boundaries for {faction} / {city}')
        start = max(0, (active[0]-7)*hop)
        end = min(len(region), (active[-1]+12)*hop)
        clip = region[start:end].copy()
        loud = rms[rms > rms.max() * .10]
        clip *= min(.86 / max(abs(clip).max(), .001), .10 / np.sqrt(np.mean(loud**2)))
        fade = RATE//100
        clip[:fade] *= np.linspace(0, 1, fade)
        clip[-fade:] *= np.linspace(1, 0, fade)
        phrase = f'The {faction} has taken {city}.'
        bank[phrase] = [round(cursor/RATE, 6), round(len(clip)/RATE, 6)]
        clips.extend([clip, np.zeros(RATE//10, dtype=np.float32)])
        cursor += len(clip) + RATE//10
        print(phrase, bank[phrase])
assert len(sys.argv) == 5 and len(bank) == 16 + 24
out = ASSETS / 'radio-war-v2.mp3'
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '1',
                '-i', '-', '-codec:a', 'libmp3lame', '-b:a', '48k', str(out)],
               input=np.concatenate(clips).astype('<f4').tobytes(), check=True)
BANK_PATH.write_text('// AI-recorded road phrases and full capture sentences; offsets in seconds.\n'
    'export const RADIO_WAR_BANK: Readonly<Record<string, readonly [number, number]>> = '
    + json.dumps(bank, indent=2) + ';\n')
