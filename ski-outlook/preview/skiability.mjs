import {session} from './session.mjs?v=182'
import {recentSnow} from './evidence.mjs?v=181'
import {influence} from './prediction.mjs?v=176'

// Pilot parameters. Relative indices, not physical snow-depth or probability estimates.
export const weights=Object.freeze({surface:.35,base:.25,recovery:.20,comfort:.20})
const cap=x=>Math.max(0,Math.min(1,x))
const surfaceLimit={'wet snow':.52,'wet granular':.52,slush:.38,ice:.22,icy:.32,'frozen granular':.48,'hard packed':.70,'spring snow':.74,'packed powder':.96,powder:1,'machine groomed':.90}
const sum=a=>a.reduce((n,x)=>n+x,0)
export function quality({snow,hist,ops,metrics,days},config=weights){
 const observed=days===0?snow:null
 const reported=observed?.surface
 const limit=surfaceLimit[reported]??null
 // Surface is a shared loss envelope: a wet report and the weather that
 // caused it cannot incur two full penalties.
 let surface=limit
 if(hist){
  const thaw=cap((hist.thaw+(hist.pendingThaw??0))/120),rain=cap((hist.rain+(hist.pendingRain??0))/12)
  const loss=Math.max(.66*thaw,.68*rain,hist.refreeze?.62:0)
  const grooming=!days&&ops?.groomed>0?.06:0
  surface=Math.min(limit??1,cap(1-loss+grooming))
 }
 const depth=days<=3?snow?.base:null
 const base=depth==null?null:Math.sqrt(cap(depth/60))
 const official=observed?recentSnow(observed.totals):null
 const modeled=hist?recentSnow(hist.totals):null
 const fresh=official??modeled
 const production=!days&&ops?.making>0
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
 return {parts,used,low:floor,high:Math.min(1,floor+1-used),conflict}
}

const distinct=xs=>new Set(xs.map(t=>t.name.trim().toLowerCase())).size
export function suitability(ops,chosen,plan,tomorrow=false,proxy=null){
 const grouped=plan?.counts
 if(!grouped&&!ops)return null
 const scheduled=grouped?plan.scheduled===true:ops?.pre===true
 const runs=ops?.runs||[]
 const groups=chosen.map(k=>grouped?.find(c=>c.k===k)||
  {k,n:distinct(runs.filter(t=>t.level===k))})
 if(groups.some(c=>c.pending))return null
 const n=proxy??sum(groups.map(c=>c.n))
 if(!n)return {empty:true}
 const breadth=Math.min(n,groups.filter(c=>c.n).length)/groups.length
 const variety=1-Math.exp(-n/3)
 const total=sum(groups.map(c=>c.total||0))
 const trails=.65*variety+.35*breadth
 // An established open fraction can support small hills; omitted rows never imply closure.
 const fraction=total?cap(n/total):null
 const runFit=total?trails+.2*(1-trails)*fraction:trails
 const relevant=new Map()
 if(tomorrow&&!grouped){
  for(const r of ops?.nextLifts||[]){
   if(r.routes.some(t=>chosen.includes(t.level)))relevant.set(r.l.id,{status:r.expected?'Expected':'Off',type:r.l.type})
  }
 }else if(grouped){
  for(const c of groups)for(const [id,status] of c.lifts||[])relevant.set(id,{status,type:ops?.rows?.find(r=>r.l.id===id)?.l.type})
 }else{
  for(const r of ops.rows){
   if(r.l.role==='transport')continue
   const edges=r.status==='Scheduled'?r.planned:r.outgoing.open
   if(edges?.some(t=>chosen.includes(t.level)))relevant.set(r.l.id,{status:r.status,type:r.l.type})
  }
 }
 const available=[...relevant.values()].filter(l=>l.status===(tomorrow&&!grouped?'Expected':scheduled?'Scheduled':'Open'))
 const names=[...relevant].filter(([,l])=>available.includes(l)).map(([id])=>ops?.rows?.find(r=>r.l.id===id)?.l.shortName).filter(Boolean)
 const capacity=sum(available.map(l=>['tow','carpet'].includes(l.type)&&!chosen.includes('Green')?.25:.55))
 // Diminishing returns preserve the first chair's contribution.
 const liftFit=relevant.size?1-Math.pow(.45,capacity/.55):null
 // Unknown lift mapping yields an interval for the 25% share, never a veto.
 return {groups,n,names,available:available.length,liftFit,runFit,
  low:.75*runFit+.25*(liftFit??0),high:.75*runFit+.25*(liftFit??1)}
}
const metricsAvailable=m=>m?.points&&m.visibilityCount>0
const round=x=>Math.round(20*x)*5
export function assess(input,config=weights){
 const {snow,hist,ops,days,view,chosen}=input
 const forecast=session(ops,days,view,input.recent,chosen)
 const scheduled=view?.scheduled===true||(!days&&ops?.pre===true&&!forecast)
 const blocked=reason=>({score:null,blocked:true,mode:'Closed',confidence:'High',reason})
 const missing=reason=>({score:null,blocked:false,mode:'Insufficient',confidence:'Insufficient',reason})
 if(view?.closed&&(days===0||scheduled))return blocked(view.notice||'Confirmed closure')
 if(!days&&ops?.ended)return missing('Reported lift hours ended')
 if(days<0||days>14)return missing('Outside skiability window')
 if(view?.scheduled&&!view.counts)return missing(view.notice||'Incomplete schedule')
 const exact=(scheduled||!days)&&!!view?.counts
 const terrain=suitability(forecast?.ops??ops,chosen,exact&&!forecast?view:null,!!forecast||days===1&&!scheduled,forecast?.proxy)
 if(!terrain||terrain.empty){
  if(terrain?.empty&&!forecast&&(exact||(!days&&ops?.nextLifts&&!ops.pre)))return blocked('No selected runs '+(scheduled?'scheduled':'open'))
  return missing(terrain?.empty?'No matching runs confirmed':'Current terrain unavailable')
 }
 if(days&&!scheduled&&!(days===1&&ops?.nextLifts)&&(ops?.pre||ops?.night))return missing('No comparable daytime report')
 const q=quality(input,config)
 if(!q.used||(q.used<=.2&&q.parts.comfort!=null))return missing('Limited snow evidence')
 const share=scheduled||forecast?1:influence(days)
 const lo=round(q.low*(1-share*(1-terrain.low)))
 const hi=round(q.high*(1-share*(1-terrain.high)))

 const partial=!exact&&!ops?.complete
 const low=!snow||(!forecast&&partial)||q.conflict||q.used<.99||terrain.liftFit==null||!hist||hist.hours<72||days>3
 const high=!low&&!days&&!scheduled&&snow?.surface&&snow.totals.every(x=>x!=null)&&hist.hours===168&&input.metrics?.visibilityCount>0
 const signals=forecast?{
  lifts:terrain.available===0?'Unknown':days===0&&ops.pre?'High':'Medium',
  terrain:forecast.proxy?'Low':forecast.prior?'Medium':'High',
  weather:!hist||!metricsAvailable(input.metrics)||q.conflict?'Low':hist.hours>=72?'High':'Medium'
 }:null
 const confidence=forecast?(signals.weather==='Low'||signals.lifts==='Unknown'||q.used<.75?'Low':'Medium'):low?'Low':high?'High':'Medium'
 const labels=terrain.groups.map(c=>c.n+' '+(c.k==='DoubleBlack'?'double black':c.k.toLowerCase())).join(' · ')
 const reasons=[view?.notice,forecast?.proxy?'Trails estimated from lift hours':forecast?.prior?'Based on recent terrain':forecast?'Expected terrain':scheduled?'Scheduled':days?'Estimated · '+Math.round(share*100)+'% terrain influence':'Reported',
  forecast?.proxy?null:labels,forecast&&terrain.names.length?'Expected · '+terrain.names.join(', '):null,!forecast&&partial?'limited coverage':null,terrain.liftFit==null?'lift fit unknown':null,
  !days&&snow?.surface,days<=3&&snow?.base!=null?snow.base+' cm base':null,
  hist?.refreeze?'refreeze risk':hist?.thaw>=48?'sustained thaw':null,q.conflict?(snow?.conflict?'inconsistent snow totals':'model and snow report differ'):null,
  !snow?'snow report unavailable':null,
  !hist?'weather history missing':hist.hours<168?'short history':null,
  !metricsAvailable(input.metrics)?'weather incomplete':null]
 // Midpoint only for narrow residual uncertainty. Keep wider missing-data ranges.
 const point=forecast&&hi-lo<=10&&terrain.liftFit!=null?
  round((q.low+q.high)/2*terrain.low):null
 return {score:point!=null?String(point):lo===hi?String(lo):lo+'–'+hi,low:lo,high:hi,blocked:false,mode:forecast?'Estimate':scheduled?'Scheduled':days?'Estimate':'Live',
  confidence,signals,reason:reasons.filter(Boolean).join(' · '),quality:q,terrain}
}

// Keep °C extrema independent of the skiability interval. The base here is
// calculated without terrain so a fallback can never include a terrain penalty.
export function present(base,result,days){
 const {low,high,...summary}=result
 if(days>=0&&!result.blocked&&result.score==null&&base.score!=null){
  const weather=base.kind==='forecast'
  return {...base,mode:weather?'Weather only':base.kind==='history'?'Historical':'Weather trend',
   confidence:'Insufficient',reason:result.reason+' · Skiability unavailable'}
 }
 return {...base,...summary}
}
