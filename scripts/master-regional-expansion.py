"""Master existing original ambience and completed expansion dispatch takes.
Usage: python scripts/master-regional-expansion.py prior_tree town.wav machinery.wav dispatch.wav
Only complete, measured voice windows are shipped; missing rows remain written news.
"""
import sys, json, importlib.util
from pathlib import Path
import numpy as np
import subprocess
root=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('pacing',Path(__file__).with_name('refine-voice-pacing.py'))
pacing=importlib.util.module_from_spec(spec);spec.loader.exec_module(pacing)
rate=pacing.RATE
prior=Path(sys.argv[1])
def stereo(file):
    return np.frombuffer(subprocess.check_output(['ffmpeg','-v','error','-i',str(file),'-ar',str(rate),'-ac','2','-f','f32le','-']),dtype='<f4').reshape(-1,2)
def output(file,x):
    subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(rate),'-ac','2','-i','-','-codec:a','libmp3lame','-b:a','80k',str(file)],input=x.astype('<f4').tobytes(),check=True)
def normal(x,target=.135):
    # Soft peak protection; raise bed RMS without clipping high transients.
    x=x-np.mean(x,axis=0)
    gain=target/max(np.sqrt(np.mean(x*x)),1e-7)
    for _ in range(5):
        y=.74*np.tanh(x*gain/.74)
        gain*=target/max(np.sqrt(np.mean(y*y)),1e-7)
    y=.74*np.tanh(x*gain/.74)
    return y
def wrap(x):
    n=2*rate; w=np.linspace(0,1,n)[:,None]
    return np.concatenate((x[n:-n],x[-n:]*(1-w)+x[:n]*w))
amb=root/'public/assets/ambience'
for name,arg in [('town-bed',sys.argv[2]),('mechanism-bed',sys.argv[3])]:
    x=normal(wrap(stereo(arg))); output(amb/(name+'.mp3'),x)
    print(name,round(20*np.log10(np.sqrt(np.mean(x*x))),1),round(float(np.max(np.abs(x))),3))
# Original town-specific layers were -22 to -29 dB RMS before in-game gain.
for name in ['wind','industry','oasis','port','monolith','fungus-farm','solar-distillery','bazaar-bed']:
    x=normal(stereo(prior/'public/assets/ambience'/(name+'.mp3')), .110 if name=='wind' else .12)
    output(amb/(name+'.mp3'),x)
    print(name,round(20*np.log10(np.sqrt(np.mean(x*x))),1),round(float(np.max(np.abs(x))),3))
old=pacing.decode(prior/'public/assets/notebook/radio-war-v3.mp3')
bank=pacing.bank(prior,'radioWarBank','RADIO_WAR_BANK')
clips=[(key,pacing.slice_original(old,*times)) for key,times in bank.items()]
rows=json.loads((root/'scripts/region-expansion-dispatches.json').read_text())['radio'][20:]
take={'path':sys.argv[4],'seconds':114,'id':'regional-expansion','rows':[dict(row,slotStart=i*5.7) for i,row in enumerate(rows)]}
accepted=[]
for key,clip,line in pacing.extract_take(take):
    try:
        tuned,metrics=pacing.compact(clip,line,'radio')
        clips.append((key,tuned));accepted.append({'key':key,'line':line})
        print(key,metrics)
    except ValueError:print('Rejected',key)
packed=pacing.pack(clips,root/'public/assets/notebook/radio-war-v4.mp3','48k')
pacing.write_bank('radioWarBank','RADIO_WAR_BANK',packed,'Readonly<Record<string, readonly [number, number]>>')
(root/'scripts/region-expansion-recorded.json').write_text(json.dumps({'radio':accepted},indent=2)+'\n')
