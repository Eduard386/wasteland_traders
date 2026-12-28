"""Pack the new character-directed recordings. Usage:
python3 scripts/pack-expressive-news.py <manifest.json> <takes-directory>
The private takes directory holds one receipt per voice/pack. Each row is a
complete utterance. Ambiguous joins and silent rows are omitted, never spliced
from different actors. Runtime selection checks complete-report coverage.
"""
import json, subprocess, sys
from pathlib import Path
import numpy as np
ROOT=Path(__file__).resolve().parents[1]
RATE=24000
HOP=RATE//100
manifest=json.loads(Path(sys.argv[1]).read_text())
receipts=Path(sys.argv[2])
speech_banks={}; reply_banks={}
reply_clips=[];reply_cursor=0
flags=[]
def encode(clips,out):
    if not clips: raise ValueError('empty bank '+str(out))
    pcm=np.concatenate(clips).astype('<f4')
    subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(RATE),'-ac','1','-i','-','-codec:a','libmp3lame','-b:a','32k',str(out)],input=pcm.tobytes(),check=True)
    return len(pcm)/RATE

def append(clips,bank,key,clip,cursor):
    bank[key]=[round(cursor/RATE,6),round(len(clip)/RATE,6)]
    gap=np.zeros(round(.09*RATE),dtype=np.float32)
    clips.extend((clip,gap))
    return cursor+len(clip)+len(gap)

for voice,packs in manifest.items():
    bank={}; reply={}; clips=[];cursor=0
    for pi,pack in enumerate(packs):
        receipt=receipts/f'{voice}-{pi}.json'
        if not receipt.exists(): 
            flags.append((voice,pi,'pack missing'))
            continue
        files=json.loads(receipt.read_text())['saved']['files']
        source=next((f for f in files if f['name'].endswith('.wav')),None)
        if not source: raise ValueError(f'no WAV for {voice} {pi}')
        path=Path(source['workspace_path'])
        if path.stat().st_size!=source['size']: raise ValueError(f'WAV size mismatch {voice} {pi}')
        pcm=np.frombuffer(subprocess.check_output(['ffmpeg','-v','error','-i',str(path),'-ac','1','-ar',str(RATE),'-f','f32le','-']),dtype='<f4')
        windows=pcm[:len(pcm)//HOP*HOP].reshape(-1,HOP)
        rms=np.sqrt(np.mean(windows**2,axis=1))
        # Find a quiet pause close to each intended line. Quiet breaths
        # are preserved with a short tail; silence must separate utterances.
        threshold=max(.0013,np.quantile(rms,.88)*.035)
        low=rms<threshold
        borders=[0];uncertain=set()
        for index,row in enumerate(pack['rows'][1:],1):
            center=round(row['slotStart']*100)
            lo=max(borders[-1]+45,center-65,5); hi=min(len(rms)-5,center+55)
            options=[i for i in range(lo,hi) if low[i-4:i+5].all()]
            if options: borders.append(min(options,key=lambda i:abs(i-center)))
            else:
                borders.append(center); uncertain.add(index)
                flags.append((voice,pi,row['key'],'uncertain join'))
        borders.append(len(rms))
        for index,row in enumerate(pack['rows']):
            lo,hi=borders[index:index+2]
            audible=np.flatnonzero(rms[lo:hi]>threshold)
            if not len(audible):
                flags.append((voice,pi,row['key'],'silent'));continue
            first=lo+audible[0];last=lo+audible[-1]+1
            if (first-lo<3 and lo>0) or (hi-last<3 and hi<len(rms)):
                flags.append((voice,pi,row['key'],'speech touches join'));continue
            length=(last-first)/100
            if length<max(.33,len(row['phrase'].split())*.095):
                flags.append((voice,pi,row['key'],'unexpectedly short'));continue
            clip=pcm[max(lo,first-7)*HOP:min(hi,last+11)*HOP].copy()
            voiced=rms[first:last]; voiced=voiced[voiced>threshold]
            # Match perceived loudness without dynamic compression. Preserve
            # the performance's own pitch range and dynamic emphasis.
            target=.105
            clip*=min(.87/max(abs(clip).max(),.001),target/max(np.sqrt(np.mean(voiced**2)),.001))
            fade=min(RATE//100,len(clip)//2)
            clip[:fade]*=np.linspace(0,1,fade);clip[-fade:]*=np.linspace(1,0,fade)
            key=row['key']
            if key.startswith('reply-'):
                reply_cursor=append(reply_clips,reply,key[6:],clip,reply_cursor)
            else:
                cursor=append(clips,bank,key,clip,cursor)
    if bank:
        out=ROOT/f'public/assets/notebook/news-v3-{voice}.mp3'
        secs=encode(clips,out)
        print(voice,len(bank),'utterances',len(reply),'replies',round(secs,1),'seconds',out.stat().st_size,'bytes')
    speech_banks[voice]=bank;reply_banks[voice]=reply

for flag in flags:print('CHECK:',*flag)
if '--check-only' not in sys.argv:
    out=ROOT/'public/assets/notebook/news-replies-v3.mp3'
    encode(reply_clips,out)
    (ROOT/'src/lib/newsSpeechBank.ts').write_text('// Generated with scripts/pack-expressive-news.py; [offset, duration] is a complete utterance.\nexport const NEWS_VOICES = '+json.dumps(list(manifest))+' as const;\nexport type NewsVoice = typeof NEWS_VOICES[number];\nexport const NEWS_SPEECH_BANK: Record<NewsVoice, Readonly<Record<string, readonly [number, number]>>> = '+json.dumps(speech_banks,separators=(',',':'))+';\n')
    (ROOT/'src/lib/newsReplyBank.ts').write_text('// Generated with scripts/pack-expressive-news.py. [offset, duration], in seconds.\nimport type { NewsVoice } from "./newsSpeechBank.ts";\nexport const NEWS_REPLY_BANK: Record<NewsVoice, Readonly<Record<string, readonly [number, number]>>> = '+json.dumps(reply_banks,separators=(',',':'))+';\n')
