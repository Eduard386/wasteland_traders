"""Pack completed original pilot ambience and independent resident lines.
Usage: python scripts/pack-pilot-audio.py <ambience-receipts> <dialogue-receipts>.
Only completed takes are used; no replacement for unavailable actors.
"""
import json
import subprocess
import sys
from pathlib import Path
import numpy as np

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'public/assets/ambience'
RATE=24000; HOP=240
OUT.mkdir(parents=True,exist_ok=True)
def decode(path,channels):
    r=json.loads(path.read_text()); wav=next(f for f in r['files'] if f['name'].endswith('.wav'))
    source=Path(wav['workspace_path'])
    if source.stat().st_size!=wav['size']:raise ValueError('Receipt size mismatch')
    pcm=np.frombuffer(subprocess.check_output(['ffmpeg','-v','error','-i',str(source),'-ac',str(channels),'-ar',str(RATE),'-f','f32le','-']),dtype='<f4')
    return r,pcm.copy()
def encode(pcm,name,channels):
    subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(RATE),'-ac',str(channels),'-i','-','-codec:a','libmp3lame','-b:a','96k' if channels==2 else '48k',str(OUT/(name+'.mp3'))],input=pcm.astype('<f4').tobytes(),check=True)
for path in sorted(Path(sys.argv[1]).glob('*.json')):
    _,pcm=decode(path,2)
    stereo=pcm.reshape(-1,2); seam=int(RATE*1.2)
    # Loop from the middle of a short overlap instead of a hard end/start cut.
    blend=np.linspace(0,1,seam)[:,None]
    tail=stereo[-seam:]*(1-blend)+stereo[:seam]*blend
    loop=np.concatenate((stereo[seam:-seam],tail))
    loop*=min(.88/max(np.abs(loop).max(),.001),.075/max(np.sqrt(np.mean(loop**2)),.001))
    encode(loop,path.stem,2)
    print(path.stem,'loop',len(loop)/RATE)
bank={}
for path in sorted(Path(sys.argv[2]).glob('*.json')):
    r,pcm=decode(path,1);slot=r['slot'];rows=r['rows']
    rms=np.sqrt(np.mean(pcm[:len(pcm)//HOP*HOP].reshape(-1,HOP)**2,axis=1))
    threshold=max(.0012,np.quantile(rms,.9)*.035);quiet=rms<threshold
    borders=[0];ambiguous=set()
    for i in range(1,len(rows)):
        center=round(i*slot*100)
        choices=[j for j in range(max(borders[-1]+40,center-70,5),min(len(rms)-5,center+45)) if quiet[j-4:j+5].all()]
        if choices:borders.append(min(choices,key=lambda j:abs(j-center)))
        else:borders.append(center);ambiguous.add(i)
    borders.append(len(rms));clips=[];cursor=0
    filename='pilot-'+path.stem
    for i,row in enumerate(rows):
        lo,hi=borders[i:i+2]
        audible=np.flatnonzero(rms[lo:hi]>threshold)
        if not len(audible) or i in ambiguous or i+1 in ambiguous:
            print('Skipped ambiguous',row['key']);continue
        first,last=lo+audible[0],lo+audible[-1]+1
        if (first-lo<3 and lo>0) or (hi-last<3 and hi<len(rms)) or (last-first)/100<max(1.2,len(row['line'].split())*.1):
            print('Skipped incomplete',row['key']);continue
        clip=pcm[max(lo,first-6)*HOP:min(hi,last+11)*HOP].copy()
        voiced=rms[first:last];voiced=voiced[voiced>threshold]
        clip*=min(.87/max(np.abs(clip).max(),.001),.105/max(np.sqrt(np.mean(voiced**2)),.001))
        fade=min(RATE//100,len(clip)//2)
        clip[:fade]*=np.linspace(0,1,fade);clip[-fade:]*=np.linspace(1,0,fade)
        bank[row['key']]=[filename,round(cursor/RATE,6),round(len(clip)/RATE,6)]
        gap=np.zeros(round(.09*RATE),dtype=np.float32);clips.extend([clip,gap]);cursor+=len(clip)+len(gap)
        print(row['key'],round(len(clip)/RATE,2))
    if clips:encode(np.concatenate(clips),filename,1)
(ROOT/'src/lib/pilotDialogueBank.ts').write_text('// Complete locally relevant pilot lines; generated with scripts/pack-pilot-audio.py.\nexport const PILOT_DIALOGUE_BANK:Readonly<Record<string,readonly [string,number,number]>> = '+json.dumps(bank,separators=(',',':'))+';\n')
