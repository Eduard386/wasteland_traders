"""Pack new commodity dialogue from reviewed timed Sound WAV reels.
Pass a JSON job manifest with name, source (private WAV path), and timed rows.
Do not publish source paths or latent files. Uncertain boundaries are omitted.
"""
import json, subprocess, sys
from pathlib import Path
import numpy as np

ROOT=Path(__file__).resolve().parents[1]
RATE=24000
HOP=240
jobs=json.loads(Path(sys.argv[1]).read_text())
bazaar={}
compound={}
news={}
radio={}
outdir=ROOT/'public/assets'
def encode(path,chunks):
    if not chunks:return
    subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(RATE),'-ac','1','-i','-','-codec:a','libmp3lame','-b:a','48k',str(path)],input=np.concatenate(chunks).astype('<f4').tobytes(),check=True)
def clips(job):
    if not job.get('source'):return
    pcm=np.frombuffer(subprocess.check_output(['ffmpeg','-v','error','-i',job['source'],'-ac','1','-ar',str(RATE),'-f','f32le','-']),dtype='<f4')
    rms=np.sqrt(np.mean(pcm[:len(pcm)//HOP*HOP].reshape(-1,HOP)**2,axis=1))
    threshold=max(.0013,np.quantile(rms,.88)*.035)
    quiet=rms<threshold
    rows=job['rows']
    splits=[0];bad=set()
    for i in range(1,len(rows)):
        target=round(rows[i]['start']*100)
        lo=max(splits[-1]+30,target-55,5);hi=min(len(rms)-5,target+24)
        options=[k for k in range(lo,hi) if quiet[k-4:k+5].all()]
        if options:splits.append(min(options,key=lambda k:abs(k-target)))
        else:splits.append(target);bad.add(i)
    splits.append(len(rms))
    for i,row in enumerate(rows):
        lo,hi=splits[i:i+2]
        audible=np.flatnonzero(rms[lo:hi]>threshold)
        if i in bad or i+1 in bad or not len(audible):
            print('skip',job['name'],row['key'],'ambiguous/silent');continue
        first,last=lo+audible[0],lo+audible[-1]+1
        if (last-first)/100 < max(.25,len(row['line'].split())*.095):
            print('skip',job['name'],row['key'],'short');continue
        chunk=pcm[max(lo,first-6)*HOP:min(hi,last+10)*HOP].copy()
        # Preserve dynamics, normalize the peak/active-RMS gently.
        active=rms[first:last];active=active[active>threshold]
        chunk*=min(.9/max(np.max(np.abs(chunk)),.001),.105/max(np.sqrt(np.mean(active**2)),.001))
        fade=min(RATE//100,len(chunk)//2)
        chunk[:fade]*=np.linspace(0,1,fade);chunk[-fade:]*=np.linspace(1,0,fade)
        yield row['key'],chunk
def pack(path,rows):
    offset=0;chunks=[];index={}
    for key,chunk in rows:
        index[key]=[round(offset/RATE,6),round(len(chunk)/RATE,6)]
        gap=np.zeros(round(.1*RATE),dtype=np.float32)
        chunks.extend([chunk,gap]);offset+=len(chunk)+len(gap)
    encode(path,chunks)
    return index
def ts(path,name,typ,index,extra=''):
    path.write_text('// Generated timed commodity utterances. Each index is a complete recording.\n'+extra+'export const '+name+': '+typ+' = '+json.dumps(index,separators=(',',':'))+';\n')
newsClips={}
for job in jobs:
    name=job['name']
    if not job.get('source'):continue
    rows=list(clips(job))
    if name=='merchant-3-cues':
        for key,chunk in rows:
            if key.startswith('offer-'):
                encode(outdir/'bazaar'/f'offer-3-{key[6:]}.mp3',[chunk])
            elif key=='deal':
                encode(outdir/'bazaar/deal-3.mp3',[chunk])
        print(name,len(rows),'cues')
    elif name.startswith('merchant-'):
        actor=int(name.split('-')[-1])
        singles=[]
        for key,chunk in rows:
            if key.startswith('offer-'):
                encode(outdir/'bazaar'/f'offer-{actor}-{key[6:]}.mp3',[chunk])
            elif key=='deal':
                encode(outdir/'bazaar'/f'deal-{actor}.mp3',[chunk])
            else:singles.append((key,chunk))
        idx=pack(outdir/'bazaar'/f'merchant-{actor}.mp3',singles)
        bazaar.update({k:[actor,*v] for k,v in idx.items()})
        print(name,'exact',len(idx),'of',len(job['rows'])-7,'cues',len(rows)-len(idx))
    elif name.startswith('compound-'):
        actor=int(name.split('-')[-1])
        idx=pack(outdir/'bazaar'/f'compound-{actor}.mp3',rows)
        compound.update({f'{actor}|{k}':[actor,*v] for k,v in idx.items()})
        print(name,'exact',len(idx),'of',len(job['rows']))
    elif name.startswith('news-'):
        actor=name.split('-')[1]
        newsClips.setdefault(actor,[]).extend(rows)
    elif name=='radio-cargo':
        keys={'water':'water','food':'food','fuel':'fuel','ammo':'ammunition','scrap':'spare parts','medicine':'medicine'}
        radio=pack(outdir/'notebook'/'radio-cargo-v2.mp3',[(f'loss-{keys[k]}',c) for k,c in rows])
        print(name,len(radio))
for actor,rows in newsClips.items():
    news[actor]=pack(outdir/'notebook'/f'news-v5-{actor}.mp3',rows)
    print(actor,len(news[actor]),'news clips')
if bazaar:ts(ROOT/'src/lib/bazaarSpeechBank.ts','BAZAAR_SPEECH_BANK','Readonly<Record<string, readonly [number, number, number]>>',bazaar)
if compound:ts(ROOT/'src/lib/bazaarCompoundSpeechBank.ts','COMPOUND_SPEECH_BANK','Readonly<Record<string, readonly [number, number, number]>>',compound)
if news:
    # All four actors are required for the existing alternating voice cast.
    voices=['male1','female1','male2','female2']
    for v in voices:news.setdefault(v,{})
    ts(ROOT/'src/lib/newsSpeechBank.ts','NEWS_SPEECH_BANK','Record<NewsVoice, Readonly<Record<string, readonly [number, number]>>>',news,'export const NEWS_VOICES = '+json.dumps(voices)+' as const;\nexport type NewsVoice = typeof NEWS_VOICES[number];\n')
if radio:ts(ROOT/'src/lib/radioCargoBank.ts','RADIO_CARGO_BANK','Readonly<Record<string, readonly [number, number]>>',radio)
