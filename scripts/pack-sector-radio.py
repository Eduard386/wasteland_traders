"""Pack the nine original modular regional dispatch phrases into their own reel.
Usage: python scripts/pack-sector-radio.py /path/to/45-second-recording.wav
The existing radio reels remain byte-for-byte unchanged.
"""
from pathlib import Path
import importlib.util
import json
import sys

root=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('pacing',Path(__file__).with_name('refine-voice-pacing.py'))
pacing=importlib.util.module_from_spec(spec)
spec.loader.exec_module(pacing)
rows=json.loads((root/'scripts/sector-radio-script.json').read_text())
take=dict(path=sys.argv[1],seconds=45,id='sector-radio',rows=[dict(row,slotStart=i*5) for i,row in enumerate(rows)])
clips=[]
for key,clip,line in pacing.extract_take(take):
    tuned,metrics=pacing.compact(clip,line,'radio')
    clips.append((key,tuned))
    print(key,metrics)
if len(clips)!=len(rows):
    raise ValueError('Do not publish an incomplete regional radio reel.')
packed=pacing.pack(clips,root/'public/assets/notebook/radio-regional-sectors.mp3','48k')
pacing.write_bank('radioRegionalBank','RADIO_REGIONAL_BANK',packed,'Readonly<Record<string, readonly [number, number]>>')
