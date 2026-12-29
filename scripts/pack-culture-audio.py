"""Export original complete culture dialogue reels and looping settlement beds.
Input: a private manifest containing local Sound WAV paths. Editorial script
is committed separately; original WAV/.dat pairs remain in the workspace.
"""
import json
import subprocess
import sys
from pathlib import Path
import numpy as np

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'public/assets/ambience'
RATE=24000
HOP=240
manifest=json.loads(Path(sys.argv[1]).read_text())
def decode(path,channels):
    return np.frombuffer(subprocess.check_output(['ffmpeg','-v','error','-i',path,'-ac',str(channels),'-ar',str(RATE),'-f','f32le','-']),dtype='<f4').copy()
def encode(pcm,name,channels):
    subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(RATE),'-ac',str(channels),'-i','-','-codec:a','libmp3lame','-b:a','96k' if channels==2 else '64k',str(OUT/(name+'.mp3'))],input=pcm.astype('<f4').tobytes(),check=True)
for item in manifest['ambience']:
    data=decode(item['path'],2).reshape(-1,2)
    seam=int(RATE*1.2)
    fade=np.linspace(0,1,seam)[:,None]
    loop=np.concatenate((data[seam:-seam],data[-seam:]*(1-fade)+data[:seam]*fade))
    loop*=min(.88/max(np.abs(loop).max(),.001),.075/max(np.sqrt(np.mean(loop**2)),.001))
    encode(loop,item['key'],2)
    print(item['key'],round(len(loop)/RATE,2),'RMS',round(float(np.sqrt(np.mean(loop**2))),4))
bank={}
for item in manifest['dialogues']:
    data=decode(item['path'],1)
    rms=np.sqrt(np.mean(data[:len(data)//HOP*HOP].reshape(-1,HOP)**2,axis=1))
    threshold=max(.0012,np.quantile(rms,.9)*.035)
    quiet=rms<threshold
    borders=[0]
    for i in range(1,len(item['rows'])):
        center=i*1100
        choices=[j for j in range(center-65,center+45) if quiet[j-4:j+5].all()]
        if not choices:raise ValueError('No quiet cut for '+item['key'])
        borders.append(min(choices,key=lambda j:abs(j-center)))
    borders.append(len(rms))
    clips=[];cursor=0;filename='culture-'+item['key']
    for i,row in enumerate(item['rows']):
        lo,hi=borders[i:i+2]
        audible=np.flatnonzero(rms[lo:hi]>threshold)
        if not len(audible):raise ValueError('Empty line '+row['id'])
        first,last=lo+audible[0],lo+audible[-1]+1
        if (last-first)/100<3 or (first-lo<3 and lo>0) or (hi-last<3 and hi<len(rms)):raise ValueError('Ambiguous line '+row['id'])
        clip=data[max(lo,first-8)*HOP:min(hi,last+13)*HOP].copy()
        voiced=rms[first:last];voiced=voiced[voiced>threshold]
        clip*=min(.87/max(np.abs(clip).max(),.001),.105/max(np.sqrt(np.mean(voiced**2)),.001))
        fade=min(RATE//100,len(clip)//2)
        clip[:fade]*=np.linspace(0,1,fade);clip[-fade:]*=np.linspace(1,0,fade)
        bank[row['id']]=[filename,round(cursor/RATE,6),round(len(clip)/RATE,6)]
        gap=np.zeros(round(.14*RATE),dtype=np.float32);clips.extend([clip,gap]);cursor+=len(clip)+len(gap)
        print(row['id'],round(len(clip)/RATE,2),'peak',round(float(np.max(np.abs(clip))),3))
    encode(np.concatenate(clips),filename,1)
(ROOT/'src/lib/cultureDialogueBank.ts').write_text('// Full local dialogue clips; source script in scripts/culture-dialogue-script.json.\nexport const CULTURE_DIALOGUE_BANK:Readonly<Record<string,readonly [string,number,number]>> = '+json.dumps(bank,separators=(',',':'))+';\n')
(ROOT/'scripts/culture-dialogue-script.json').write_text(json.dumps([{k:v for k,v in d.items() if k!='path'} for d in manifest['dialogues']],indent=2)+'\n')
