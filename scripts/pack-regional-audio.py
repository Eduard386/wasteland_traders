"""Master original regional dispatches, band reports, encounter Foley and market bed.

Usage: python scripts/pack-regional-audio.py /private/new-sounds /private/prior-tree
Input directories hold the original WAV + continuation pair for each take.
Only mastered game MP3s and timing indexes are checked into Git.
"""
from pathlib import Path
import sys, importlib.util
import numpy as np
import subprocess
import json
spec=importlib.util.spec_from_file_location('pacing',Path(__file__).with_name('refine-voice-pacing.py'))
pacing=importlib.util.module_from_spec(spec);spec.loader.exec_module(pacing)
root=Path(__file__).resolve().parents[1]
src=Path(sys.argv[1])
def take(name):
    return pacing.decode(next((src/name).glob('*.wav')))
rate=pacing.RATE
def extract(name,slot,rows):
    pcm=take(name)
    for i,(key,line) in enumerate(rows):
        clip=pcm[i*slot*rate:(i+1)*slot*rate]
        tuned,metrics=pacing.compact(clip,line,'radio')
        # Match levels but preserve natural pitch and dynamic emphasis.
        rms=pacing.rms_frames(tuned);active=rms[rms>max(.0015,float(rms.max())*.04)]
        volume=min(.85/max(float(np.max(np.abs(tuned))),.001),.105/max(float(np.sqrt(np.mean(active**2))),.001))
        print(key,metrics)
        yield key,tuned*volume
prior=Path(sys.argv[2])
old=prior/'public/assets/notebook/radio-war-v2.mp3'
bank=pacing.bank(prior,'radioWarBank','RADIO_WAR_BANK')
pcm=pacing.decode(old)
obsolete={'gang-start','gang-end','patrol-victory','blockade','washout','inspect-blocked','inspect-open','open'}
clips=[(key,pacing.slice_original(pcm,*times)) for key,times in bank.items() if key not in obsolete]
gangs=[('flint','The Flint Teeth'),('salt','The Salt Crows'),('glass','The Glass Knives'),('cairns','The Black Cairns'),('fangs','The Dry Fangs')]
regions=[('flint','Flint Escarpment'),('salt','Saltwind Flats'),('serev','Serev Narrows'),('cinder','Cinder Reach'),('pale','The Pale Steppe')]
gang_rows=[(f'gang-{id}-{state}',line) for id,name in gangs for state,line in [('start',f'{name} are holding up caravans. Keep clear.'),('end',f'{name} have left the road.'),('robbed',f'{name} robbed a convoy.')]]
gang_rows.append(('patrol-victory','Patrol has driven the gang off. The road is under guard.'))
region_rows=[(f'dust-{id}-{state}',line) for id,name in regions for state,line in [('start',f'Dust storm over {name}. Expect twice the usual travel time.'),('end',f'The dust has settled over {name}. Travel times are normal again.')]]
clips+=list(extract('gangRadio',4,gang_rows))+list(extract('regionRadio',6,region_rows))
packed=pacing.pack(clips,root/'public/assets/notebook/radio-war-v3.mp3','48k')
pacing.write_bank('radioWarBank','RADIO_WAR_BANK',packed,'Readonly<Record<string, readonly [number, number]>>')
manifest={'radio':[dict(key=k,line=l) for k,l in gang_rows+region_rows]}
(root/'scripts/regional-radio-script.json').write_text(json.dumps(manifest,indent=2)+'\n')
def peaklevel(pcm,peak):
    return pcm*peak/max(np.max(np.abs(pcm)),.001)
def stereo(name):
    f=next((src/name).glob('*.wav'))
    return np.frombuffer(subprocess.check_output(['ffmpeg','-v','error','-i',str(f),'-ar','24000','-ac','2','-f','f32le','-']),dtype='<f4').reshape(-1,2)
def encode_stereo(file,data):
    subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar','24000','-ac','2','-i','-','-codec:a','libmp3lame','-b:a','80k',str(file)],input=data.astype('<f4').tobytes(),check=True)
# Blend a short end/start overlap so the recurring market layer has no hard seam.
bed=stereo('bazaar');length=rate*2
window=np.linspace(0,1,length)[:,None]
bed=np.concatenate((bed[length:-length],bed[-length:]*(1-window)+bed[:length]*window))
encode_stereo(root/'public/assets/ambience/bazaar-bed.mp3',peaklevel(bed,.70))
def encounter(fx,voice,rows,output):
    scene=peaklevel(stereo(fx),.68)
    raw=take(voice)
    for start,end,line,position in rows:
        v,_=pacing.compact(raw[int(start*rate):int(end*rate)],line,'dialogue')
        v=peaklevel(v,.73)
        at=int(position*rate);n=min(len(v),len(scene)-at)
        if n<=0:raise ValueError('voice outside scene')
        # Duck only near dialogue; the threat and echo retain their own dynamics.
        duck=np.ones(len(scene));lo=max(0,at-int(.12*rate));hi=min(len(scene),at+n+int(.18*rate))
        duck[lo:at]=np.linspace(1,.48,at-lo);duck[at:at+n]=.48;duck[at+n:hi]=np.linspace(.48,1,hi-at-n)
        scene*=duck[:,None];scene[at:at+n]+=v[:n,None]*np.array([.97,1.0])
    scene=peaklevel(scene,.91)
    encode_stereo(root/'public/assets/encounters'/output,scene)
encounter('robberySfx','banditVoice',[(.40,4.05,'Leave the cargo. Keep your hands where I can see them.',2.0),(4.6,7.7,"Don't make us ask again.",6.2)],'ambush-robbed.mp3')
encounter('guardSfx','guardVoice',[(.4,3.4,'Down! Stay behind me.',.7),(5.5,9.0,"They're gone. Check the cargo.",6.1)],'ambush-guarded.mp3')
