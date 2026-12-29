// One device-local observation. Reuse names only within current verified edges.
export function remember(ops,previous,now){
 const stamp=previous?.at
 const recent=Number.isFinite(stamp)&&stamp<=now&&now-stamp<=36*3600000&&
  Array.isArray(previous.names)&&previous.names.length<=100&&previous.names.every(n=>typeof n==='string')
 if(!ops?.nextLifts||ops.pre||ops.beforeHours||ops.ended||!ops.rows.some(r=>r.status==='Open')||
    !ops.runs.length||!(ops.observedAt<=now)||recent&&stamp>=ops.observedAt)return recent?previous:null
 return {at:ops.observedAt,names:ops.runs.map(t=>t.name)}
}

// Use the same evidence on both sides of midnight. Dated plans take precedence.
export function session(ops,days,view,recent,chosen){
 if(!ops?.nextLifts||view?.scheduled||view?.closed||
    !(days===1||days===0&&(ops.pre||ops.beforeHours)))return null
 const selected=t=>chosen.includes(t.level)
 const candidates=ops.nextLifts.filter(r=>r.expected)
 const named=ops.runs.length?new Set(ops.runs.map(t=>t.name)):new Set(recent?.names)
 const observed=candidates.some(r=>r.possible.some(t=>selected(t)&&named.has(t.name)))
 const nextLifts=ops.nextLifts.map(r=>({...r,routes:observed?
  r.possible.filter(t=>named.has(t.name)):r.possible}))
 const runs=ops.runs.length?ops.runs:nextLifts.filter(r=>r.expected).flatMap(r=>r.routes)
 // Without observed availability, count at most one distinct route per lift.
 // Shared routes cannot earn repeated credit. No change to live trail records.
 const distinct=new Set()
 if(!observed&&!ops.runs.length){
  const options=candidates.map(r=>r.possible.filter(selected).map(t=>t.name.trim().toLowerCase()))
  for(const routes of options.sort((a,b)=>a.length-b.length)){
   const name=routes.find(n=>!distinct.has(n))
   if(name)distinct.add(name)
  }
 }
 return {ops:{...ops,nextLifts,runs},proxy:distinct.size||null,prior:observed&&!ops.runs.length}
}
