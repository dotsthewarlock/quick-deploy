import assert from 'node:assert/strict'
import fs from 'node:fs'
import {model,tripTerrain} from '../preview/live.mjs'
import {priority} from '../preview/decision.mjs'
import {applyOperations,terrainFit} from '../preview/engine.mjs'
const read=p=>JSON.parse(fs.readFileSync(new URL(p,import.meta.url)))
const ids=read('identities.json')
const today='2026-12-27',tomorrow='2026-12-28',green=['Green']
const data=k=>read('../data/lifts/'+k+'.json')
const d=data('stowe')
function fixture(hour,k='stowe'){
 const checked=Date.parse(today+'T'+hour+':00Z')
 return {resort:k,checked,liftTime:checked,trailTime:checked,
  lifts:ids[k].lifts.map(([id,name])=>({id,name,status:'Open',start:'08:00',end:'16:00'})),
  trails:ids[k].trails.map(([id,name])=>({id,name,status:'Open',level:'Green'}))}
}
const run=f=>model(f.resort==='stowe'?d:data(f.resort),f,f.checked)
const early=fixture('12:59'),active=fixture('13:00')
const s=run(early),a=run(active)
assert(s.pre&&s.terrain.scheduled&&!s.openRuns.length)
assert(s.rows.every(r=>r.status==='Scheduled'&&!r.outgoing.open.length))
assert(s.rows.some(r=>priority(r,new Set(green)).recommended))
assert(a.rows.some(r=>r.outgoing.open.length)&&!a.pre)
assert(run(fixture('21:00')).rows.every(r=>r.status==='Closed'))
const row=a.rows.find(r=>r.outgoing.open.length)
assert(priority(row,new Set(green)).recommended)
assert(!priority(row,new Set(['Blue'])).recommended)
assert(!priority({...row,status:'On hold'},new Set(green)).recommended)
assert(!priority({...row,l:{role:'transport'}},new Set(green)).recommended)
assert(priority(row,new Set(green)).rank<priority({...row,status:'Scheduled',planned:row.outgoing.open},new Set(green)).rank)
const partial=structuredClone(early)
partial.trails.length=2
assert.equal(run(partial).terrain,null)
assert.equal(run({...early,trailTime:early.checked-86400000}).terrain,null)
assert(!model(d,early,early.checked+601000).rows.some(r=>r.planned.length))
const t=fixture('06:00','tremblant')
t.lifts.forEach(l=>{l.start=l.end=null})
assert(run(t).rows.every(r=>r.status==='Unknown'&&!r.outgoing.open.length))
const w={value:80,kind:'forecast'},date={days:0,date:today}
const score=(v,when=date)=>applyOperations(w,when,v,green)
const fit={counts:[{k:'Green',n:8,total:10,lifts:new Map([[1,'Closed']])}]}
assert.equal(score(fit).value,60) // closed support is not a trail veto
assert.equal(score({...fit,scheduled:true,date:today}).value,60)
fit.counts[0].lifts.set(1,'Scheduled')
assert.equal(score({...fit,scheduled:true,date:today}).value,80)
assert.equal(score(fit).value,60)
fit.counts[0].lifts=null
assert.equal(score(fit).mode,'Runs only')
fit.counts[0].pending=true
assert.equal(score(fit).mode,'Weather only')
assert.equal(score({closed:true}).blocked,true)
assert.equal(terrainFit(a.terrain,['Blue']).mode,'Weather only')
const next={days:1,date:tomorrow}
assert.equal(score(a.terrain,next).mode,'Weather only')
assert.equal(tripTerrain(d,active,a,tomorrow,today,active.checked),null)
const plan={...structuredClone(active),confirmed:true,date:tomorrow}
for(const x of [...plan.lifts,...plan.trails])x.status='Scheduled'
const future=p=>tripTerrain(d,{...active,schedules:[p]},a,tomorrow,today,active.checked)
assert(future(plan)?.scheduled)
assert.match(score(future(plan),next).mode,/Scheduled/)
for(const patch of [{date:today},{confirmed:false},{resort:'brighton'},{checked:0},{trails:[]},{lifts:active.lifts}]){
 assert.equal(future({...plan,...patch}),null)
}
console.log('PASS scheduled/live, delayed, closure, incomplete, stale, selected terrain, weights, date isolation')
