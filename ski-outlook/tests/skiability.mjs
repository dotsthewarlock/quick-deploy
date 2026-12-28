import assert from 'node:assert/strict'
import fs from 'node:fs'
import {model,levels} from '../preview/live.mjs'
import {snowReport,history,recentSnow,operations} from '../preview/evidence.mjs'
import {assess,weights,quality,suitability} from '../preview/skiability.mjs'
const read=p=>JSON.parse(fs.readFileSync(new URL(p,import.meta.url)))
const d=read('../data/lifts/brighton.json'),ids=read('identities.json').brighton
const H=3600000,now=1798494823228
// Sanitized reported facts from Dec 28 2026, local ET. No synthetic weather in replay.
const raw={id:'brighton',kind:'snow',checked:1798494818714,time:1798486260000,
 values:{base:38,snow24:0,snow48:0,snow7:0},surface:'Wet Snow'}
const feed={resort:'brighton',checked:now,liftTime:1798494751528,trailTime:1798494751528,
 context:{groomed:4},lifts:ids.lifts.map(([id,name])=>({id,name,start:'09:00',end:'21:00',status:'Open'})),
 trails:ids.trails.map(([id,name])=>({id,name,level:[3293,3294].includes(id)?'Blue':'TerrainPark',status:'Open'}))}
const state=model(d,feed,now),ops=operations(feed,state,now),snow=snowReport(raw,d.resort,now)
const chosen=['Green','Blue'],reference={ops,snow,chosen,days:0}
const replay=assess(reference)
assert.equal(state.terrain,null)
assert.deepEqual(replay.terrain.groups.map(c=>c.n),[0,2])
assert.equal(replay.terrain.available,1)
assert(replay.low>=20&&replay.high<=40&&replay.confidence==='Low')
assert.equal(assess({...reference,chosen:['Green']}).score,null)
assert.equal(assess({...reference,view:{closed:true}}).blocked,true)
console.log('REPLAY Dec28 reports only',replay.score,replay.confidence,'2 blue, one relevant lift')
for(const patch of [{id:'wrong'},{kind:'ops'},{checked:now-3*H},{time:now-25*H},{time:now+H},{unavailable:true}])
 assert.equal(snowReport({...raw,...patch},'brighton',now),null)
const invalid=snowReport({...raw,values:{base:'38',snow24:10,snow48:2}},'brighton',now)
assert.equal(invalid.base,null);assert(invalid.conflict)
assert.equal(recentSnow([4,6,16]),6.2)
assert.equal(recentSnow([null,null,null]),null)
assert.equal(recentSnow([0,0,0]),0)
assert.equal(operations({...feed,trailTime:now-3*H},state,now),null)
assert.equal(operations({...feed,retrievedOnly:true},state,now),null)
const w={received:now,t:Array.from({length:169},(_,i)=>Math.floor(now/H)*3600+(i-168)*3600),
 members:[[-4,80,0,0].map(x=>Array(169).fill(x))]}
const scan=()=>history(w,now,now,d.tz||'America/Detroit',t=>t)
const hist=scan()
assert.equal(hist.hours,168);assert(hist.possibleMaking>0)
w.members[0][0][155]=5;w.members[0][3][156]=1
assert(scan().refreeze);assert.equal(scan().thaw,5);assert.equal(scan().rain,1)
w.members[0][2][161]=3;assert(!scan().refreeze);assert.deepEqual(scan().totals,[3,3,3])
w.members[0][0][160]=null;assert.equal(scan(),null)
const metrics={visibilityCount:1,points:{wind:0,fog:0,cold:0,heat:0,rain:0}}
const test={...reference,metrics,hist}
assert.deepEqual(quality(test),quality({...test,hist:{...hist,possibleMaking:0}}))
assert(quality({...test,ops:{...ops,making:2}}).low>quality(test).low)
assert.equal(assess({...test,snow:null,ops:null}).score,null)
assert.equal(assess({...test,days:1,view:{scheduled:true,closed:true}}).blocked,true)
const runs=Array.from({length:12},(_,i)=>({name:'Trail '+i,level:chosen[i%2]}))
const full={...ops,runs,complete:true,rows:[0,1].map(i=>({l:{role:'ski',type:'chair',id:i},status:'Open',outgoing:{open:[runs[i]]}}))}
const ideal={...test,ops:full,snow:{...snow,surface:'packed powder',base:65,totals:[12,12,12]},hist:{...hist,totals:[12,12,12]}}
const typical={...test,ops:full,snow:{...snow,surface:'machine groomed'},hist:{...hist,thaw:30}}
const dry={...typical,snow:{...snow,surface:'hard packed',base:28},hist:{...hist,thaw:56}}
const wet={...test,ops:{...full,runs:runs.slice(0,3),rows:full.rows.slice(0,1)},hist:{...hist,thaw:110,rain:9}}
for(const [label,row,min,max] of [['excellent',ideal,85,100],['mild groomed',typical,70,85],['limited replenishment',dry,55,70],['wet limited',wet,30,50]]){
 const a=assess(row);console.log('SYNTHETIC',label,a.score,a.confidence)
 assert(a.low>=min&&a.high<=max,label)
}
for(let mask=1;mask<16;mask++){
 const selected=levels.filter((_,i)=>mask&(1<<i))
 let prior=0
 for(let i=1;i<=runs.length;i++){
  const v=suitability({...full,runs:runs.slice(0,i)},selected)
  if(!v.empty){assert(v.low>=prior);prior=v.low;assert.equal(v.low,.75*v.runFit+.25*(v.liftFit??0))}
 }
}
assert(assess({...ideal,snow:null}).confidence!=='High')
assert.equal(assess({...ideal,ops:{...full,rows:[]}}).blocked,false)
const later=assess({...test,days:1}),week=assess({...test,days:7})
assert(later.low>0&&week.low>0)
for(let thaw=1;thaw<=150;thaw++)
 assert(quality({...dry,hist:{...hist,thaw}}).low<=quality({...dry,hist:{...hist,thaw:thaw-1}}).low)
let maxShift=0
for(const k in weights)for(const delta of [-.05,.05]){
 const config=Object.fromEntries(Object.entries(weights).map(([key,w])=>[key,key===k?w+delta:w*(1-weights[k]-delta)/(1-weights[k])]))
 const scores=[ideal,typical,dry,wet].map(v=>{
  const a=assess(v,config);maxShift=Math.max(maxShift,Math.abs(a.low-assess(v).low));return a.low
 })
 assert(scores.every((x,i)=>!i||scores[i-1]>=x))
}
console.log('PASS 15 masks, 150 thaw steps, +/-5pp normalized sensitivity, max rounded shift',maxShift)
