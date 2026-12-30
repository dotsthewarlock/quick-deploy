import {influence} from './prediction.mjs?v=176'

// One device-local observation. Reuse names only within current verified edges.
export function remember(ops,previous,now){
 const stamp=previous?.at
 const recent=Number.isFinite(stamp)&&stamp<=now&&now-stamp<=36*3600000&&
  Array.isArray(previous.names)&&previous.names.length<=100&&previous.names.every(n=>typeof n==='string')
 if(!ops?.nextLifts||ops.pre||ops.beforeHours||ops.ended||!ops.rows.some(r=>r.status==='Open')||
    !ops.runs.length||!(ops.observedAt<=now)||recent&&stamp>=ops.observedAt)return recent?previous:null
 return {at:ops.observedAt,names:ops.runs.map(t=>t.name)}
}


const key=t=>t.name.trim().toLowerCase()
const minutes=s=>Number(s.slice(0,2))*60+Number(s.slice(3))
const overlaps=(hours,lesson)=>!lesson||!hours||hours[0]<lesson.end&&hours[1]>lesson.start

// Produce selected trail and lift evidence once. No forecast enters live rows.
export function session({ops,days,view,recent,chosen,lesson,plan}){
 const closed=reason=>({closed:true,reason})
 if(view?.closed||plan?.operations?.status==='Closed')return closed(view?.notice||'Confirmed closure')
 const rows=ops?.rows||[]
 const awaiting=ops?.nextLifts?.some(r=>r.status==='Scheduled'&&r.hours&&ops.clock>=r.hours[0]&&
  minutes(ops.clock)-minutes(r.hours[0])<15)&&!rows.some(r=>r.status==='Open')
 const exact=view?.scheduled&&view.counts
 const predict=!exact&&!!(days||ops?.pre||ops?.beforeHours||awaiting)
 const live=!predict&&!exact
 if(!days&&ops?.ended)return {reason:'Session ended'}
 if(days>14&&!exact)return {reason:'Terrain unconfirmed'}
 if(!exact&&!ops?.nextLifts)return {reason:'Operations unavailable'}
 const mode=exact?'Scheduled':live?'Live':'Estimate'
 const cuts=items=>new Set((Array.isArray(items)?items:[]).filter(x=>x?.status==='Closed'&&x.name).map(key))
 const excluded=cuts(plan?.trails),off=cuts(plan?.lifts)
 const runs=new Map(),lifts=new Map()
 const selected=t=>chosen.includes(t.level)&&!excluded.has(key(t))&&!t.partial&&!t.restricted
 function addRun(t,weight){
  const prior=runs.get(key(t))
  if(selected(t)&&(!prior||prior.weight<weight||prior.weight===weight&&prior.level==='Carpet'&&t.level==='Green'))
   runs.set(key(t),{...t,weight})
 }
 function addLift(id,level,weight){
  const l=rows.find(r=>r.l.id===id)?.l
  if(l&&off.has(key(l)))return
  if(l?.type==='carpet'&&!chosen.includes('Carpet'))return
  if(l?.type!=='carpet'&&level==='Carpet'&&!chosen.includes('Green'))return
  const unit=l?.type==='tow'&&level!=='Green'?.25:.55
  if((lifts.get(id)?.capacity??0)<unit*weight)lifts.set(id,{capacity:unit*weight,name:l?.shortName||id})
 }
 const groups=exact||live&&view?.counts
 const counts=[]
 let total=0
 if(groups){
  for(const c of groups.filter(c=>chosen.includes(c.k))){
   if(c.pending)return {reason:'Selected terrain unconfirmed'}
   total+=c.total||0
   if(c.n)counts.push({level:c.k,n:c.n,weight:1})
   if(c.n)for(const [id,status] of c.lifts||[])if(status===(live?'Open':'Scheduled'))addLift(id,c.k,1)
  }
 }else if(live){
  for(const t of ops.runs)addRun(t,1)
  for(const r of rows)if(r.status==='Open'&&overlaps(r.hours,lesson))
   for(const t of r.outgoing.open)if(selected(t))addLift(r.l.id,t.level,1)
 }else{
  const prior=new Set((recent?.names||[]).map(name=>key({name})))
  const reported=new Set(ops.runs.map(key))
  const decay=days<=1?1:influence(days)
  for(const r of ops.nextLifts){
   if(!r.expected||off.has(key(r.l))||!overlaps(r.hours,lesson))continue
   if(!days&&['Delayed','On hold'].includes(r.status))continue
   for(const t of r.possible.filter(selected)){
    // Provisional evidence weights. A map alone establishes potential only.
    const support=reported.has(key(t))?1:prior.has(key(t))?.8:.5
    addRun(t,support*decay)
    addLift(r.l.id,t.level,decay)
   }
  }
 }
 if(!runs.size&&!counts.length)return live||exact?closed('No suitable trails '+(live?'open':'scheduled')):
  {reason:'No matching terrain verified for this session'}
 return {mode,runs:groups?counts:[...runs.values()].sort((a,b)=>key(a).localeCompare(key(b))),lifts:[...lifts.values()].sort((a,b)=>a.name.localeCompare(b.name)),
  total,notice:view?.notice,scheduled:!!exact||!!ops?.pre||awaiting}
}
