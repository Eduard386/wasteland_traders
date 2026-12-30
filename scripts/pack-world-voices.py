"""Pack current original world voices and period-appropriate environmental cues.

Usage: python scripts/pack-world-voices.py /private/manifest.json
Manifest contains radio (fixed slots), news (independent line windows and cast),
and effects (one WAV per cue). Retain the originals privately; only indexes
and compressed recordings belong in the repository.
"""
import json
import subprocess
import sys
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
RATE = 24000
HOP = RATE // 100
NOTEBOOK = ROOT / 'public/assets/notebook'
AMBIENCE = ROOT / 'public/assets/ambience'
LIB = ROOT / 'src/lib'
data = json.loads(Path(sys.argv[1]).read_text())

def decode(path):
    return np.frombuffer(subprocess.check_output([
        'ffmpeg','-v','error','-i',str(path),'-ac','1','-ar',str(RATE),'-f','f32le','-'
    ]), dtype='<f4')

def encode(path, clips, bitrate='48k'):
    subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(RATE),
                    '-ac','1','-i','-','-codec:a','libmp3lame','-b:a',bitrate,str(path)],
                   input=np.concatenate(clips).astype('<f4').tobytes(),check=True)

def level(clip,target=.105,fade_seconds=.015):
    clip=clip.copy()
    whole=len(clip)//HOP*HOP
    rms=np.sqrt(np.mean(clip[:whole].reshape(-1,HOP)**2,axis=1))
    active=rms[rms>max(.001,float(np.max(rms))*.05)]
    if not len(active):raise ValueError('No signal')
    clip*=min(.85/max(float(np.max(np.abs(clip))),.001),target/max(float(np.sqrt(np.mean(active**2))),.001))
    fade=min(round(RATE*fade_seconds),len(clip)//2)
    clip[:fade]*=np.linspace(0,1,fade)
    clip[-fade:]*=np.linspace(1,0,fade)
    return clip

def slots(take):
    raw=decode(take['path'])
    rows=take['rows']
    if 'slot' in take:
        rows=[dict(row,slotStart=i*take['slot'],slotEnd=(i+1)*take['slot']) for i,row in enumerate(rows)]
    whole=len(raw)//HOP*HOP
    rms=np.sqrt(np.mean(raw[:whole].reshape(-1,HOP)**2,axis=1))
    threshold=max(.0012,float(np.quantile(rms,.93))*.035)
    silent=rms<threshold
    # Find a genuine quiet region near each intended boundary. If speech touches
    # the cut, do not retain that line. Keep each sentence entirely intact.
    borders=[0]
    for row in rows[1:]:
        pos=round(row['slotStart']*100)
        options=[i for i in range(max(borders[-1]+40,pos-65,5),min(len(rms)-5,pos+65)) if silent[i-4:i+5].all()]
        borders.append(min(options,key=lambda i:abs(i-pos)) if options else pos)
    borders.append(len(rms))
    for i,row in enumerate(rows):
        lo,hi=borders[i:i+2]
        active=np.flatnonzero(rms[lo:hi]>threshold)+lo
        if not len(active):
            print('SKIP silent',row['key']);continue
        # Discard only a tiny isolated opening tick followed by true silence.
        if active[0]-lo<3 and len(active)>1:
            gaps=np.flatnonzero(np.diff(active)>=21)
            if len(gaps):
                cut=gaps[0]+1
                if active[cut-1]-lo<15 and max(rms[active[:cut]])<.08*max(rms[lo:hi]):active=active[cut:]
        first,last=active[0],active[-1]+1
        words=len(row['line'].split())
        duration=(last-first)/100
        if first-lo<3 or hi-last<4 or duration<max(.5,words*.13):
            print('SKIP boundary',row['key'],round(duration,2),first-lo,hi-last);continue
        clip=level(raw[max(lo,first-8)*HOP:min(hi,last+14)*HOP])
        print('OK',row['key'],round(duration,2))
        yield row['key'],clip

def pack(segments):
    bank={};clips=[];cursor=0
    for key,clip in segments:
        if key in bank:raise ValueError(f'Duplicate {key}')
        bank[key]=[round(cursor/RATE,6),round(len(clip)/RATE,6)]
        clips.extend((clip,np.zeros(RATE//10,dtype='f4')))
        cursor+=len(clip)+RATE//10
    return bank,clips

def write_bank(path,export,bank,typ='Readonly<Record<string, readonly [number, number]>>'):
    path.write_text('// Generated with scripts/pack-world-voices.py; complete takes, seconds.\n'
                    +f'export const {export}: {typ} = '+json.dumps(bank,ensure_ascii=False,separators=(',',':'))+';\n')

if 'radio' in data:
    bank,clips=pack((key,clip) for take in data['radio'] for key,clip in slots(take))
    if clips:
        encode(NOTEBOOK/'radio-war-v2.mp3',clips,'32k')
        write_bank(LIB/'radioWarBank.ts','RADIO_WAR_BANK',bank)
        print('RADIO',len(bank))
if 'news' in data:
    voices=['male1','female1','male2','female2']
    speech={v:{} for v in voices}
    replies={v:{} for v in voices}
    reply_clips=[];reply_cursor=0
    for voice in voices:
        rows=[pair for take in data['news'] if take['voice']==voice for pair in slots(take)]
        bank,clips=pack((key,clip) for key,clip in rows if not key.startswith('reply-'))
        speech[voice]=bank
        if clips:encode(NOTEBOOK/f'news-v4-{voice}.mp3',clips,'32k')
        for key,clip in rows:
            if not key.startswith('reply-'):continue
            replies[voice][key[6:]]=[round(reply_cursor/RATE,6),round(len(clip)/RATE,6)]
            reply_clips.extend((clip,np.zeros(RATE//10,dtype='f4')))
            reply_cursor+=len(clip)+RATE//10
        print('NEWS',voice,len(bank),len(replies[voice]))
    if reply_clips:encode(NOTEBOOK/'news-replies-v4.mp3',reply_clips,'32k')
    (LIB/'newsSpeechBank.ts').write_text('// Generated with scripts/pack-world-voices.py; complete statements.\n'
        'export const NEWS_VOICES = ["male1","female1","male2","female2"] as const;\n'
        'export type NewsVoice = typeof NEWS_VOICES[number];\n'
        'export const NEWS_SPEECH_BANK: Record<NewsVoice, Readonly<Record<string, readonly [number, number]>>> = '
        +json.dumps(speech,separators=(',',':'))+';\n')
    (LIB/'newsReplyBank.ts').write_text('// Generated with scripts/pack-world-voices.py.\n'
        'import type { NewsVoice } from "./newsSpeechBank.ts";\n'
        'export const NEWS_REPLY_BANK: Record<NewsVoice, Readonly<Record<string, readonly [number, number]>>> = '
        +json.dumps(replies,separators=(',',':'))+';\n')
if 'hospitality' in data:
    bank,clips=pack((key,clip) for take in data['hospitality'] for key,clip in slots(take))
    if clips:encode(AMBIENCE/'union-hospitality.mp3',clips,'40k')
    write_bank(LIB/'hospitalityBank.ts','HOSPITALITY_BANK',bank)
    print('HOSPITALITY',list(bank))
if 'effects' in data:
    # Keep the old bank unchanged, put new foley in an independent reel.
    def effect_segments():
        for entry in data['effects']:
            raw=decode(entry['path'])
            # Gain-match quiet but non-silent source recordings before detecting activity.
            peak=float(np.max(np.abs(raw)))
            if peak<.0005:
                print('SKIP effectively silent effect',entry['key']);continue
            yield entry['key'],level(raw/max(peak,.001)*.6,.065,.12)
    bank,clips=pack(effect_segments())
    if clips:encode(AMBIENCE/'desert-world-cues.mp3',clips,'48k')
    write_bank(LIB/'worldCueBank.ts','WORLD_CUE_BANK',bank)
    print('FOLEY',list(bank))
