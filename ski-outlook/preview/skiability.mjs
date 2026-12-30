import {session} from './session.mjs?v=192'
import {recentSnow} from './evidence.mjs?v=190'

// Pilot parameters. Relative indices, not physical snow-depth or probability estimates.
export const weights=Object.freeze({surface:.35,base:.25,recovery:.20,comfort:.20})
const cap=x=>Math.max(0,Math.min(1,x))
const surfaceLimit={'wet snow':.52,'wet granular':.52,slush:.38,ice:.22,icy:.32,'frozen granular':.48,'hard packed':.70,'spring snow':.74,'packed powder':.96,powder:1,'machine groomed':.90}
const sum=a=>a.reduce((n,x)=>n+x,0)
export function quality({snow,hist,ops,metrics,days,chosen=[]},config=weights){
 const relevant=days===0?(ops?.runs||[]).filter(t=>chosen.includes(t.level)&&!t.partial&&!t.restricted):[]
 const observed=days===0?snow:null
 const reported=observed?.surface
 const limit=surfaceLimit[reported]??null
 // Surface is a shared loss envelope: a wet report and the weather that
 // caused it cannot incur two full penalties.
 let surface=limit
 if(hist){
  const thaw=cap((hist.thaw+(hist.pendingThaw??0))/120),rain=cap((hist.rain+(hist.pendingRain??0))/12)
  const loss=Math.max(.66*thaw,.68*rain,hist.refreeze?.62:0)
  const grooming=relevant.some(t=>t.groomed===true)?.06:0
  surface=Math.min(limit??1,cap(1-loss+grooming))
 }
 const depth=days<=3?snow?.base:null
 const base=depth==null?null:Math.sqrt(cap(depth/60))
 const official=observed?recentSnow(observed.totals):null
 const modeled=hist?recentSnow(hist.totals):null
 const fresh=official??modeled
 const production=relevant.some(t=>t.making===true)
 // Confirmed activity is weak evidence, never a fabricated snowfall amount.
 const recovery=fresh==null?null:cap(.35+.65*cap(fresh/12)+(production?.05:0))
 const points=metrics?.points
 // With history, wetness and heat are already in the surface envelope.
 const exposure=hist?0:(points?.rain+points?.heat)
 const comfort=points?cap(1+(points.wind+points.fog+points.cold+exposure)/60):null
 const parts={surface,base,recovery,comfort}
 // Missing components bound the result. Never renormalize away adverse evidence.
 const known=Object.keys(parts).filter(k=>Number.isFinite(parts[k]))
 const used=sum(known.map(k=>config[k]))
 const floor=sum(known.map(k=>config[k]*parts[k]))
 const conflict=!!snow?.conflict||(!hist?.forecastHours&&official!=null&&modeled!=null&&Math.abs(official-modeled)>5)
 return {parts,used,value:floor,conflict}
}


// Every input is bounded and nondecreasing at fixed selection and inventory.
export function suitability(evidence,chosen){
 const {runs,lifts,total}=evidence
 const n=sum(runs.map(t=>(t.n??1)*t.weight))
 const breadth=sum(chosen.map(k=>Math.max(0,...runs.filter(t=>t.level===k).map(t=>t.weight))))/chosen.length
 const fit=.65*(1-Math.exp(-n/3))+.35*breadth
 const runFit=fit+.2*(1-fit)*(total?cap(n/total):0)
 const capacity=sum(lifts.map(l=>l.capacity))
 const liftFit=1-Math.pow(.45,capacity/.55)
 return {n,names:lifts.map(l=>l.name),runFit,liftFit,value:.75*runFit+.25*liftFit}
}
function confidence(e,q,{hist,metrics,days}){
 const predicted=e.mode==='Estimate'
 return {
  lifts:!e.lifts.length?'Unknown':!predicted||e.scheduled?'High':days<=1?'Medium':'Low',
  terrain:!predicted?'High':e.runs.some(t=>t.weight<=.5)?'Low':'Medium',
  weather:!hist||!metrics?.visibilityCount||q.conflict||q.used<.75?'Low':hist.hours>=72?'High':'Medium'
 }
}
export function assess(input){
 const {days,hist,snow,chosen}=input
 const e=session(input)
 if(e.closed)return {mode:'Closed',score:'0',blocked:true,reason:e.reason,confidence:'High'}
 const q=quality(input)
 const climate=days>=8?input.climate:null
 const daily=[q.parts.surface,q.parts.base,q.parts.recovery].some(Number.isFinite)
 if(climate){
  const weight=input.metrics&&daily?climate.weight:0
  q.value=weight*q.value+(1-weight)*climate.value
  q.source=(weight?'Daily forecast + ':'')+climate.source
  if(e.reason)return {mode:'Conditions',score:null,index:Math.round(q.value*100),confidence:'Low',
   reason:[input.view?.notice,q.source,e.reason].filter(Boolean).join(' · ')}
 }
 if(e.reason||days<0||!climate&&(days>14||!daily))
  return {mode:'Unavailable',score:null,reason:e.reason||'Conditions unavailable',confidence:'Insufficient'}
 const terrain=suitability(e,chosen)
 const score=String(Math.round(20*q.value*terrain.value)*5)
 const signals=confidence(e,q,input)
 if(climate)signals.weather='Low'
 const reason=[q.source,e.notice,e.mode==='Estimate'?(e.runs.some(t=>t.physical||t.weight===.5)?
  'Includes mapped terrain · opening unconfirmed':'Based on recent terrain'):null,
  terrain.names.length?(e.mode==='Live'?'Serving ':'Expected ')+terrain.names.join(', '):'No matching lift verified',
  terrain.runFit<.5?'Limited trail choice':null,!days&&snow?.surface,
  days<=3&&snow?.base!=null?snow.base+' cm base':null,
  climate?null:hist?.refreeze?'Refreeze risk':hist?.thaw>=48?'Sustained thaw':null,
  !climate&&q.parts.comfort!=null&&q.parts.comfort<.8?'Weather exposure':null,!climate&&q.used<.99?'Incomplete conditions':null]
 return {score,mode:e.mode,signals,quality:q,terrain,reason:reason.filter(Boolean).join(' · ')}
}
