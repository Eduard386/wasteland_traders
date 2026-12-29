"""Extract individual complete offer introductions and Deal confirmations.
Usage: python scripts/pack-bazaar-confirm.py <private-receipts-dir>.
Inputs are separate same-character continuations of existing merchant takes.
No concatenation of words or voice substitution.
"""
import json
import subprocess
import sys
from pathlib import Path
import numpy as np

ROOT=Path(__file__).resolve().parents[1]
RATE=24000
HOP=RATE//100
out=ROOT/'public/assets/bazaar'
for path in sorted(Path(sys.argv[1]).glob('actor-*.json')):
    data=json.loads(path.read_text())
    actor=int(path.stem.split('-')[-1])
    slot=data['slot'];rows=data['rows']
    wav=next(f for f in data['files'] if f['name'].endswith('.wav'))
    audio=Path(wav['workspace_path'])
    if audio.stat().st_size!=wav['size']:raise ValueError('receipt size mismatch')
    pcm=np.frombuffer(subprocess.check_output(['ffmpeg','-v','error','-i',str(audio),'-ac','1','-ar',str(RATE),'-f','f32le','-']),dtype='<f4')
    if abs(len(pcm)/RATE-slot*len(rows))>.15:raise ValueError('unexpected extension length')
    rms=np.sqrt(np.mean(pcm[:len(pcm)//HOP*HOP].reshape(-1,HOP)**2,axis=1))
    threshold=max(.0013,np.quantile(rms,.88)*.035)
    borders=[0];ambiguous=set()
    quiet=rms<threshold
    for i in range(1,len(rows)):
        center=round(i*slot*100)
        choices=[j for j in range(max(borders[-1]+40,center-55,5),min(len(rms)-5,center+45)) if quiet[j-4:j+5].all()]
        if choices:borders.append(min(choices,key=lambda j:abs(j-center)))
        else:borders.append(center);ambiguous.add(i)
    borders.append(len(rms))
    for i,row in enumerate(rows):
        lo,hi=borders[i:i+2]
        audible=np.flatnonzero(rms[lo:hi]>threshold)
        if not len(audible) or i in ambiguous or i+1 in ambiguous:raise ValueError(f'Uncertain slot actor {actor}: {row["key"]}')
        first,last=lo+audible[0],lo+audible[-1]+1
        if row['key']=='deal':
            # The one-word slot sometimes contains two clearly separated
            # performances. Keep a single entire voiced island instead of
            # playing a long dead-air gap and a second agreement. This does
            # not cut within an utterance; the gap threshold is 350 ms.
            strong=np.flatnonzero(rms[lo:hi]>max(threshold,np.max(rms[lo:hi])*.06))+lo
            islands=np.split(strong,np.flatnonzero(np.diff(strong)>35)+1)
            viable=[x for x in islands if len(x) and 25<=x[-1]-x[0]+1<=180]
            if viable:
                chosen=max(viable,key=lambda x:float(np.sum(rms[x]**2)))
                first,last=int(chosen[0]),int(chosen[-1])+1
        minimum=.27 if row['key']=='deal' else max(.7,len(row['line'].split())*.085)
        if (first-lo<3 and lo>0) or (hi-last<3 and hi<len(rms)) or (last-first)/100<minimum:raise ValueError(f'Truncated or silent actor {actor}: {row["key"]}')
        clip=pcm[max(lo,first-6)*HOP:min(hi,last+13)*HOP].copy()
        voiced=rms[first:last];voiced=voiced[voiced>threshold]
        clip*=min(.87/max(np.abs(clip).max(),.001),.105/max(np.sqrt(np.mean(voiced**2)),.001))
        fade=min(RATE//100,len(clip)//2)
        clip[:fade]*=np.linspace(0,1,fade);clip[-fade:]*=np.linspace(1,0,fade)
        name=f'deal-{actor}.mp3' if row['key']=='deal' else f'offer-{actor}-{row["key"]}.mp3'
        subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(RATE),'-ac','1','-i','-','-codec:a','libmp3lame','-b:a','48k',str(out/name)],input=clip.astype('<f4').tobytes(),check=True)
        print(name,round(len(clip)/RATE,2),'seconds')
