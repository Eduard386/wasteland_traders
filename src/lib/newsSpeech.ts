import type {RadioReport} from './types.ts';
import {NEWS_CLIPS} from './newsSpeechBank.ts';
import type {Clip} from './recordedSpeech.ts';
export type NewsSpeech={parts:string[]};
export const SPEECH_GAP=.18;
export function newsSpeech(report:RadioReport,_castIndex=report.day):NewsSpeech|undefined{
  void _castIndex;
  let parts:string[];
  if(report.kind==='market'){
    const condition=report.condition==='scarce'?'scarce':report.condition==='abundant'?'abundant':report.previous==='scarce'?'recovered':'normal';
    const alternate=report.rumorVoice===1&&(condition==='scarce'||condition==='abundant')?'rumor2-':'';
    parts=[`${alternate}city-${report.cityId}`,`${alternate}${condition}-${report.good}`];
  }else if(report.kind==='caravan'){
    parts=[`destination-${report.to}`,`cargo-${report.good}`];
  }else if(report.kind==='freight_loss'){
    parts=[`city-${report.to}`,`loss-${report.good}`];
  }else if(['drought','harvest','epidemic','fire','breakdown'].includes(report.kind)&&'cityId' in report&&'change' in report){
    parts=[`city-${report.cityId}`,`${report.kind}-${report.change}${report.kind==='breakdown'?`-${report.good}`:''}`];
    if(report.kind==='fire'&&report.change==='started')report.goods.forEach(g=>parts.push(`fire-good-${g}`));
    if(report.kind==='epidemic'&&report.change==='started'&&report.sourceCityId)parts.push('convoy-sick');
  }else return;
  return parts.every(p=>NEWS_CLIPS[p])?{parts}:undefined;
}
export function newsSpeechClips(speech:NewsSpeech):Clip[]{return speech.parts.map(p=>NEWS_CLIPS[p]);}
export function newsSpeechDuration(speech:NewsSpeech){return newsSpeechClips(speech).reduce((n,p)=>n+p[2],0)+Math.max(0,speech.parts.length-1)*SPEECH_GAP;}
