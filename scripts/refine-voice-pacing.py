"""Retempo the game's *spoken* clips without changing pitch, terms or identities.

Usage: python scripts/refine-voice-pacing.py --source /private/prior-tree
       [--takes /private/character-takes] [--report /tmp/pacing.json]
The source contains the original assets and indexes. The destination is the
working repository. Never run this on an already processed output; the
source is intentionally independent. New takes are optional, indexed by
complete sentences, and must match the supplied original role and keys.
The report contains only measurements, not a claim of perceptual quality.
"""
from pathlib import Path
import argparse
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
import json
import re
import subprocess
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
RATE = 24000
HOP = RATE // 100
MAX_RATE = 1.55
TARGET = 135

def load_json(path):
    return json.loads(path.read_text())

def bank(root, filename, name):
    p = root / 'src/lib' / (filename + '.ts')
    s = p.read_text()
    begin = s.index(' = ', s.index('export const ' + name)) + 3
    return json.loads(s[begin:].strip().rstrip(';'))

def write_bank(filename, name, data, typ):
    p = ROOT / 'src/lib' / (filename + '.ts')
    lead = '// Refined complete speech clips: measured offsets and durations, seconds.\n'
    if filename == 'newsSpeechBank':
        lead += 'export const NEWS_VOICES = ["male1","female1","male2","female2"] as const;\nexport type NewsVoice = typeof NEWS_VOICES[number];\n'
    if filename == 'newsReplyBank':
        lead += 'import type { NewsVoice } from "./newsSpeechBank.ts";\n'
    p.write_text(lead + f'export const {name}: {typ} = ' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ';\n')

def decode(path):
    return np.frombuffer(subprocess.check_output(['ffmpeg','-v','error','-i',str(path),'-ac','1','-ar',str(RATE),'-f','f32le','-']), dtype='<f4')

def encode(path, pcm, bitrate='40k'):
    path.parent.mkdir(parents=True,exist_ok=True)
    subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(RATE),'-ac','1','-i','-','-codec:a','libmp3lame','-b:a',bitrate,str(path)],input=pcm.astype('<f4').tobytes(),check=True)

def rms_frames(pcm):
    n = len(pcm)//HOP*HOP
    return np.sqrt(np.mean(pcm[:n].reshape(-1,HOP)**2,axis=1))

def quiet_mask(pcm):
    rms = rms_frames(pcm)
    # Fixed low noise floor plus relative threshold. Never classify faint
    # fricatives by the level of a loud stressed vowel alone.
    threshold = max(.0012, float(np.quantile(rms,.95))*.018)
    return rms < threshold

def spans(mask):
    edges = np.flatnonzero(np.diff(np.r_[False, mask, False]))
    return list(zip(edges[::2],edges[1::2]))

def wc(line):
    return len(re.findall(r"[\w]+(?:['’-][\w]+)*", re.sub(r'\[[^\]]*\]', '', line or '')))

def fade(clip,seconds=.009):
    x=clip.copy()
    n=min(round(RATE*seconds),len(x)//2)
    if n:
        ramp=np.linspace(0,1,n,dtype='float32')
        x[:n]*=ramp
        x[-n:]*=ramp[::-1]
    return x

def compact(pcm, line='', kind='dialogue'):
    """Shorten only genuinely quiet gaps; preserve at least 160 ms between
    voiced regions and 70/100 ms around the edge. Per-sentence pitch-preserving
    tempo only where measured word density is low. Never speed up quick speech.
    """
    before=len(pcm)/RATE
    quiet=quiet_mask(pcm)
    if not len(quiet) or np.all(quiet):
        raise ValueError('silent speech slice')
    active=np.flatnonzero(~quiet)
    start=max(0,active[0]-7)*HOP
    end=min(len(pcm),(active[-1]+11)*HOP)
    x=pcm[start:end]
    quiet=quiet_mask(x)
    maxgap=.18 if kind=='radio' else .24
    cut=[]
    for a,b in spans(quiet):
        # Leave brief thinking pauses and natural consonant closures untouched.
        if a>0 and b<len(quiet) and (b-a)>=35:
            # Remove the middle only, preserving the breath edges and room tone.
            keep=round(maxgap*100)
            aa=(a+keep//2)*HOP;bb=(b-(keep-keep//2))*HOP
            if bb-aa>=HOP*8:cut.append((aa,bb))
    if cut:
        chunks=[];pos=0
        for a,b in cut:
            chunks.append(x[pos:a]);pos=b
        chunks.append(x[pos:]);x=np.concatenate(chunks)
    words=wc(line)
    compacted=len(x)/RATE
    measured=words*60/max(compacted,.05) if words else None
    # Keep normal or quick performances intact. Moderately quicker when the
    # original was genuinely stretched, not simply when an actor speaks slowly.
    speed=min(MAX_RATE,max(1,TARGET/measured)) if measured and measured < 116 and words>=2 else 1
    if speed>1.03:
        x=np.frombuffer(subprocess.check_output(['ffmpeg','-v','error','-f','f32le','-ar',str(RATE),'-ac','1','-i','-','-af',f'atempo={speed:.5f}','-f','f32le','-'],input=x.astype('<f4').tobytes()),dtype='<f4')
    # Avoid tiny transients on encoded reel boundaries; no gating within words.
    x=fade(x)
    if len(x)<RATE*.14 or not np.isfinite(x).all() or np.max(np.abs(x))<.003:
        raise ValueError('invalid processed speech')
    return x, {'before':round(before,3),'after':round(len(x)/RATE,3),
        'words':words,'tempo':round(speed,3),'removedGaps':len(cut),
        'longestQuietBefore':round(max((b-a for a,b in spans(quiet_mask(pcm))),default=0)/100,3),
        'longestQuietAfter':round(max((b-a for a,b in spans(quiet_mask(x))),default=0)/100,3)}

def slice_original(raw, offset, duration):
    a,b=round(offset*RATE),round((offset+duration)*RATE)
    if a<0 or b>len(raw)+RATE*.035 or b<=a: raise ValueError('out of bounds')
    return raw[a:min(b,len(raw))]

def extract_take(take):
    """Each timed row must have quiet on either side, plausible duration and
    active signal. Don't splice across a boundary or invent missing words."""
    raw=decode(Path(take['path']))[:round(take['seconds']*RATE)]
    rms=rms_frames(raw)
    # The renderer can emit a nearly inaudible startup tick (~-55dB).
    # Use a slightly higher threshold for boundary detection only, not speech editing.
    silent=rms<max(.003,float(np.quantile(rms,.95))*.022)
    rows=take['rows']
    borders=[0]
    for row in rows[1:]:
        ideal=round(row['slotStart']*100)
        candidates=[i for i in range(max(borders[-1]+25,ideal-25,4),min(len(silent)-4,ideal+25)) if silent[i-3:i+4].all()]
        borders.append(min(candidates,key=lambda i:abs(i-ideal)) if candidates else ideal)
    borders.append(len(silent))
    for i,row in enumerate(rows):
        lo,hi=borders[i:i+2]
        active=np.flatnonzero(~silent[lo:hi])+lo
        if not len(active):continue
        first,last=active[0],active[-1]+1
        length=(last-first)/100
        if first-lo<3 or hi-last<4 or length<max(.45,wc(row['line'])*.17):
            print('Rejected take window',take['id'],row['key'],round(length,2),first-lo,hi-last)
            continue
        clip=raw[max(lo,first-7)*HOP:min(hi,last+11)*HOP]
        # Match level without altering the actor's dynamics.
        rms=rms_frames(clip);act=rms[rms>max(.0015,np.max(rms)*.04)]
        if not len(act):continue
        peak=float(np.max(np.abs(clip)))
        gain=min(.85/max(peak,.001),.105/max(float(np.sqrt(np.mean(act**2))),.001))
        yield row['key'],clip*gain,row['line']

def pack(clips,filename,bitrate='40k'):
    out={};parts=[];cursor=0
    for key,clip in clips:
        if key in out:raise ValueError('duplicate clip '+str(key))
        out[key]=[round(cursor/RATE,6),round(len(clip)/RATE,6)]
        parts.extend((clip,np.zeros(RATE//10,dtype='float32')))
        cursor+=len(clip)+RATE//10
    encode(filename,np.concatenate(parts),bitrate)
    audio=decode(filename)
    assert cursor/RATE <= len(audio)/RATE+.05
    return out

def run(args):
    src=args.source.resolve()
    if src==ROOT:raise ValueError('source and destination must differ')
    asset=ROOT/'public/assets';old=src/'public/assets'
    scripts=src/'scripts'
    world=load_json(scripts/'world-voice-script.json')
    speech_lines={v:{} for v in ['male1','female1','male2','female2']}
    for group in world['news']:
        speech_lines[group['voice']].update({r['key']:r['line'] for r in group['rows']})
    hospitality_lines={r['key']:r['line'] for group in world['hospitality'] for r in group['rows']}
    radio_lines={r['key']:r['line'] for r in world['radio']}
    # All preexisting sources are copied before running the script.
    metrics=[];replacements={};accepted=[]
    if args.takes and args.takes.exists():
        for file in sorted(args.takes.glob('*.json')):
            take=load_json(file)
            for key,clip,line in extract_take(take):
                role=take['voice']
                if take['id'].startswith('news-'):
                    # New actors get the same factual keys as the original leads.
                    if key not in speech_lines['male1'] or key.startswith('reply-'):continue
                elif take['id'].startswith('radio-'):
                    if key not in radio_lines or role!='radio':continue
                elif take['id'].startswith('hospitality-'):
                    if key not in hospitality_lines or not key.startswith('hospitality-'+role):continue
                elif take['id'].startswith('replies-'):
                    if key not in speech_lines[role] or not key.startswith('reply-'):continue
                else:continue
                replacements[(role,key)]=(clip,line);accepted.append((role,key,line))
    def process(role,key,raw,line,kind='dialogue'):
        x,m=compact(raw,line,kind)
        m.update(role=role,key=key);metrics.append(m)
        return key,x
    def map_slices(b,raw,lines,role,kind='dialogue'):
        def one(item):
            key,rng=item
            return process(role,key,slice_original(raw,*rng),lines.get(key,''),kind)
        with ThreadPoolExecutor(max_workers=4) as pool:return list(pool.map(one,b.items()))
    plain='Readonly<Record<string, readonly [number, number]>>'
    typed='Record<NewsVoice, Readonly<Record<string, readonly [number, number]>>>'
    b=bank(src,'radioWarBank','RADIO_WAR_BANK')
    radio_raw=decode(old/'notebook/radio-war-v2.mp3')
    radio_clips=[]
    for key,rng in b.items():
        pcm,line=replacements.get(('radio',key),(slice_original(radio_raw,*rng),radio_lines[key]))
        radio_clips.append(process('radio',key,pcm,line,'radio'))
    new=pack(radio_clips,asset/'notebook/radio-war-v2.mp3','40k')
    write_bank('radioWarBank','RADIO_WAR_BANK',new,plain)
    b=bank(src,'radioVoiceBank','RADIO_VOICE_BANK')
    new=pack(map_slices(b,decode(old/'notebook/radio-voice-neural-v2.mp3'),{k:k for k in b},'date','radio'),asset/'notebook/radio-voice-neural-v2.mp3','48k')
    write_bank('radioVoiceBank','RADIO_VOICE_BANK',new,plain)
    oldnews=bank(src,'newsSpeechBank','NEWS_SPEECH_BANK')
    newnews={voice:{} for voice in oldnews}
    for voice,b in oldnews.items():
        out=[]
        if b:
            out=map_slices(b,decode(old/f'notebook/news-v4-{voice}.mp3'),speech_lines[voice],voice)
        for (role,key),(pcm,line) in replacements.items():
            if role==voice and key in speech_lines['male1'] and not key.startswith(('reply-','hospitality-')):
                out.append(process(role,key,pcm,line))
        if out:newnews[voice]=pack(out,asset/f'notebook/news-v4-{voice}.mp3','32k')
    write_bank('newsSpeechBank','NEWS_SPEECH_BANK',newnews,typed)
    oldreply=bank(src,'newsReplyBank','NEWS_REPLY_BANK')
    rraw=decode(old/'notebook/news-replies-v4.mp3')
    combo=[]
    for voice,b in oldreply.items():
        for key,rng in b.items():
            replacement=replacements.get((voice,'reply-'+key))
            pcm,line=replacement or (slice_original(rraw,*rng),speech_lines[voice].get('reply-'+key,''))
            combo.append(process(voice+'-reply',voice+'|'+key,pcm,line))
    flat=pack(combo,asset/'notebook/news-replies-v4.mp3','32k')
    write_bank('newsReplyBank','NEWS_REPLY_BANK',{voice:{k:flat[voice+'|'+k] for k in oldreply[voice]} for voice in oldreply},typed)
    hosp=bank(src,'hospitalityBank','HOSPITALITY_BANK');raw=decode(old/'ambience/union-hospitality.mp3');out=[]
    for key,rng in hosp.items():
        voice=key.split('-')[1]
        pcm,line=replacements.get((voice,key),(slice_original(raw,*rng),hospitality_lines[key]))
        out.append(process('hospitality',key,pcm,line))
    write_bank('hospitalityBank','HOSPITALITY_BANK',pack(out,asset/'ambience/union-hospitality.mp3'),plain)
    # Retain all named characters and merchant actor identifiers. Their
    # recordings already exist; tighten their internal quiet gaps only when
    # a measurable problem is found. Never touch ambience or effects.
    lines={}
    for k,v in load_json(scripts/'faction-dialogue-script.json').items():lines[k]=v
    for side in ['north','south']:
        for row in load_json(scripts/'faction-renewal-script.json')[side]:lines[row['id']]=row['line']
    for group in load_json(scripts/'culture-dialogue-script.json'):
        for row in group['rows']:lines[row['id']]=row['line']
    for group in load_json(scripts/'pilot-dialogue-manifest.json'):
        for row in group['rows']:lines[row['key']]=row['line']
    for row in load_json(scripts/'resident-dialogue-script.json'):lines[row['id']]=row['text']
    # Home scene wording is intentionally left unchanged; remove conspicuous
    # silent gaps only when no authoritative script exists.
    named=[
      ('factionAudioBank','FACTION_AUDIO_BANK','faction-'),
      ('factionRenewalBank','FACTION_RENEWAL_BANK',''),
      ('cultureDialogueBank','CULTURE_DIALOGUE_BANK',''),
      ('pilotDialogueBank','PILOT_DIALOGUE_BANK',''),
      ('residentAudioBank','RESIDENT_AUDIO_BANK',''),
      ('homeAudioBank','HOME_AUDIO_BANK','')]
    named_type='Readonly<Record<string, readonly [string, number, number]>>'
    for filename,var,prefix in named:
        b=bank(src,filename,var);groups=defaultdict(dict);updated=dict(b)
        for key,(file,s,d) in b.items():groups[file][key]=[s,d]
        for file,group in groups.items():
            oldpath=old/'ambience'/(prefix+file+'.mp3')
            raw=decode(oldpath)
            edited=map_slices(group,raw,lines,filename)
            oldsum=sum(d for s,d in group.values());estimated=sum(len(c)/RATE for _,c in edited)
            if oldsum-estimated<max(.6,oldsum*.06):
                continue
            idx=pack(edited,asset/'ambience'/(prefix+file+'.mp3'),'48k')
            for k,(s,d) in idx.items():updated[k]=[file,s,d]
        if updated!=b:write_bank(filename,var,updated,named_type)
    # Banked bazaar offers retain exact actor and quote. Retempo only when a
    # material >6% reduction is measured; Deal files and SFX are untouched.
    for filename,var,prefix,manifest,compound in [
        ('bazaarSpeechBank','BAZAAR_SPEECH_BANK','merchant-', 'bazaar-voice-manifest.json',False),
        ('bazaarCompoundSpeechBank','COMPOUND_SPEECH_BANK','compound-', 'bazaar-compound-manifest.json',True)]:
        b=bank(src,filename,var);groups=defaultdict(dict);updated=dict(b);quote={}
        for batch in load_json(scripts/manifest):
            actor=batch['speaker']
            for row in batch['rows']:
                quote[(actor, f'{actor}|{row["key"]}' if compound else row['key'])]=row['line']
        for key,(actor,s,d) in b.items():groups[actor][key]=[s,d]
        for actor,group in groups.items():
            raw=decode(old/'bazaar'/f'{prefix}{actor}.mp3')
            actorlines={k:quote.get((actor,k),'') for k in group}
            edited=map_slices(group,raw,actorlines,'bazaar-'+str(actor))
            before=sum(d for s,d in group.values());after=sum(len(c)/RATE for _,c in edited)
            if before-after<max(.6,before*.06):continue
            idx=pack(edited,asset/'bazaar'/f'{prefix}{actor}.mp3','48k')
            for k,(s,d) in idx.items():updated[k]=[actor,s,d]
        if updated!=b:
            # Preserve the original export type (including optional missing keys).
            oldts=(src/'src/lib'/(filename+'.ts')).read_text()
            typ=oldts[oldts.index(':',oldts.index('export const '+var))+1:oldts.index(' = ',oldts.index('export const '+var))].strip()
            write_bank(filename,var,updated,typ)
    # Track input rows actually used by the two newly available reporters so
    # captions/keys remain reproducible without publishing voice IDs or paths.
    additions=[{'voice':v,'key':k,'line':line} for v,k,line in accepted]
    (ROOT/'scripts/character-voice-script.json').write_text(json.dumps({
       'direction':'Original voices: veteran with dry candor and impatience; keeper with composed authority, varied emphasis. Normal connected conversation, no artificial pauses. Independent complete sentences.',
       'accepted':additions},ensure_ascii=False,indent=2)+'\n')
    args.report.write_text(json.dumps(metrics,indent=2)+'\n')
    for role in ['radio','male1','female1','male2','female2','hospitality','date']:
        m=[x for x in metrics if x['role']==role]
        if m:print(role,len(m),round(sum(x['before'] for x in m),1),'->',round(sum(x['after'] for x in m),1),'seconds')
    print('New independently indexed statements:',len(accepted))
    print('New lead bank counts:',{v:len(b) for v,b in newnews.items()})

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--source',type=Path,required=True)
    parser.add_argument('--takes',type=Path)
    parser.add_argument('--report',type=Path,required=True)
    run(parser.parse_args())
