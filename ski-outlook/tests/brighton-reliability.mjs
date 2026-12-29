import assert from 'node:assert/strict'
import {project} from '../preview/prediction.mjs'
import {remember} from '../preview/session.mjs'
import fs from 'node:fs'
import {parse} from '../worker/lifts.mjs'
import {model} from '../preview/live.mjs'
import {operations} from '../preview/evidence.mjs'
import {suitability,present,assess} from '../preview/skiability.mjs'
const read=p=>JSON.parse(fs.readFileSync(new URL(p,import.meta.url)))
const d=read('../data/lifts/brighton.json'),ids=read('identities.json').brighton
const now=Date.parse('2026-12-28T17:00Z')
const payload={ResortId:36,IsSuccessful:true,Date:now,
 Lifts:ids.lifts.map(([Id,Name])=>({Id,Name,Status:'Open',OpenTime:'09:00',CloseTime:'21:00'})),
 GroomingAreas:[{Trails:ids.trails.map(([Id,Name])=>({Id,Name,IsOpen:true,Difficulty:Id<3300?'Blue':'TerrainPark'}))}]}
const parseFeed=(labels,input=payload)=>parse('brighton',labels+'<script>FR.TerrainStatusFeed = '+JSON.stringify(input,null,1)+';</script>',now)
const labels='<b>3 / 12</b> Lifts Open <div>4 / 25</div> trails Open'
const f=parseFeed(labels)
const m=x=>model(d,x,now)
const inferred=x=>m(x).rows.filter(r=>r.inferred).length
assert.equal(inferred(f),9)
assert.equal(inferred(parseFeed(labels.replace('25','26'))),9)
assert.equal(m(f).health,'Reconciled')
assert.equal(m(f).rows.filter(r=>r.status==='Open').length,3)
const zero=structuredClone(payload)
zero.Lifts.forEach(l=>l.Status='Closed')
zero.GroomingAreas[0].Trails.forEach(t=>t.IsOpen=false)
const closed=parseFeed('0 / 12 Lifts Open 0 / 25 Trails Open',zero)
assert.equal(inferred(closed),9)
assert.equal(m(closed).rows.filter(r=>r.status==='Closed').length,12)
for(const x of [parseFeed(''),parseFeed(labels+' 1/12 Lifts Open'),parseFeed('2/12 Lifts open 4/25 Trails open'),
 parseFeed(labels.replace('4 / 25','3 / 25')),{...f,checked:now-660000},{...f,liftTime:now-10800000},
 {...f,retrievedOnly:true},{...f,lifts:f.lifts.map((l,i)=>i?l:{...l,id:9999})},
 {...f,lifts:[...f.lifts,f.lifts[0]]}])assert.equal(inferred(x),0)
const ops=operations(f,m(f),now)
const live={counts:[{k:'Blue',n:2,total:8,lifts:new Map([['chair-2','Open'],['chair-3','Scheduled']])}]}
assert.equal(suitability(ops,['Blue'],live).available,1)
live.counts[0].lifts.delete('chair-3')
assert.equal(suitability(ops,['Blue'],live).available,1)
assert.equal(suitability(ops,['Blue'],{...live,scheduled:true}).available,0)
live.counts[0].lifts.set('chair-2','Scheduled')
assert.equal(suitability(ops,['Blue'],{...live,scheduled:true}).available,1)
const pre={...f,lifts:f.lifts.map(l=>({...l,start:'14:00'}))}
const planned=operations(pre,m(pre),now)
assert(planned.pre&&planned.runs.length===4&&!m(pre).openRuns.length)
assert.equal(suitability(planned,['Blue']).available,1)
const base={score:'80',kind:'forecast',low:-6,high:3}
const missing=assess({days:1,chosen:['Blue']})
assert.equal(present(base,missing,1).mode,'Weather only')
assert.equal(present(base,missing,0).mode,'Weather only')
assert.equal(present(base,assess({days:1,view:{scheduled:true,closed:true}}),1).score,null)
assert.equal(present(base,{low:25,high:35,score:'25–35'},0).high,3)
// Evening report: the live list is closed. Only tomorrow can infer from hours.
const evening=Date.parse('2026-12-29T03:00Z')
const after={...f,lifts:closed.lifts,totals:{...f.totals,lifts:closed.totals.lifts},
 checked:evening,liftTime:evening,trailTime:evening}
const night=model(d,after,evening)
const forecast=operations(after,night,evening)
assert.equal(night.rows.filter(r=>r.status==='Open').length,0)
assert.equal(forecast.nextLifts.filter(x=>x.expected).length,3)
assert.equal(suitability(forecast,['Blue']).available,0)
const input={days:1,ops:forecast,chosen:['Blue'],snow:{base:40},hist:{hours:168,thaw:0,rain:0,totals:[0,0,0]}}
const estimate=assess(input)
assert.equal(estimate.mode,'Estimate')
assert.equal(estimate.terrain.available,1)
assert(Math.abs(estimate.terrain.low-(.75*estimate.terrain.runFit+.25*.55))<1e-10)
assert.equal(assess({...input,days:2}).terrain.available,0)
for(const start of [null,'22:00','bad']){
 const x={...after,lifts:after.lifts.map(l=>l.id===3299?{...l,start}:l)}
 const changed=assess({...input,ops:operations(x,model(d,x,evening),evening)})
 assert.equal(changed.terrain.available,0)
 assert(changed.terrain.low<estimate.terrain.low)
}
const target='2026-12-29'
const restricted={...after,schedules:[{resort:'brighton',date:target,confirmed:true,checked:evening,operations:{status:'Closed'}}]}
const view=project(d,restricted,night,target,1,null,null,evening)
assert(assess({...input,view}).blocked)
assert.equal(model(d,{...after,checked:evening-660000},evening).nextLifts,null)
const midnight=Date.parse('2026-12-29T05:01Z')
assert.equal(model(d,{...after,checked:midnight,liftTime:midnight-120000,trailTime:midnight-120000},midnight).nextLifts,null)
console.log('PASS Brighton tomorrow hours, override, stale, rollover, selected 75/25, live isolation')
console.log('PASS Brighton totals, conflicts, freshness, explicit vs inferred, live vs scheduled, fallback, closure, temperature isolation')

// 01:44 ET, Brighton report at 01:36. No trail has IsOpen=true.
const at=Date.parse('2026-12-29T06:44Z')
const overnight={...closed,checked:at,liftTime:at-480000,trailTime:at-480000,
 lifts:closed.lifts.map(l=>({...l,status:'Scheduled'}))}
const early=model(d,overnight,at)
assert.equal(early.health,'Reconciled')
assert.equal(early.openRuns.length,0)
assert.equal(early.rows.filter(r=>r.status==='Scheduled').length,3)
assert.equal(early.rows.filter(r=>r.status==='Closed').length,9)
const dawn={...input,days:0,chosen:['Green','Blue'],ops:operations(overnight,early,at),snow:{base:38,totals:[0,0,0]}}
const cold=assess(dawn)
assert(cold.score&&cold.mode==='Estimate'&&cold.low>0&&cold.signals.lifts==='High'&&cold.signals.terrain==='Low')
const recent=remember(ops,null,now)
assert(recent&&remember(dawn.ops,recent,at)===recent)
assert.equal(remember(null,recent,now+37*3600000),null)
const warm=assess({...dawn,recent})
assert(warm.low>0&&warm.terrain.available===1&&warm.reason.includes('recent terrain'))
const last={...closed,checked:evening,liftTime:evening,trailTime:evening}
const endOps=operations(last,model(d,last,evening),evening)
assert(endOps.ended)
assert.equal(assess({...dawn,ops:endOps,recent,days:1}).terrain.available,1)
assert(assess({...dawn,view:{scheduled:true,closed:true},recent}).blocked)
const unknown={...overnight,lifts:overnight.lifts.map(l=>({...l,status:'Unknown'})),trails:overnight.trails.map(t=>({...t,status:'Unknown'}))}
assert(model(d,unknown,at).rows.every(r=>r.status==='Closed'))
assert.equal(model(d,{...unknown,totals:f.totals},at).nextLifts,null)
assert.equal(assess({...dawn,ops}).mode,'Live')
const pair={counts:[{k:'Blue',n:2,lifts:new Map([['a','Open'],['b','Open']])}]}
const fit=suitability(ops,['Blue'],pair).liftFit
assert(fit>.55&&fit<1)
console.log('PASS 01:44 ET synthetic replay, cold',cold.score,'recent',warm.score,'live, closed, rollover, conflicts and diminishing returns')

// 02:04 ET recorded operating state. Approximate weather inputs: constant
// peak gust, no recent replenishment and refreeze. No raw hourly archive.
const stamp=Date.parse('2026-12-29T07:04Z')
const replay={...overnight,checked:stamp,liftTime:stamp,trailTime:stamp}
const report=model(d,replay,stamp)
const scenario={...dawn,ops:operations(replay,report,stamp),snow:{...dawn.snow,surface:'wet snow'},
 hist:{...dawn.hist,refreeze:true,hours:150},metrics:{visibilityCount:1,points:{wind:-6.25,cold:0,fog:0}}}
for(const snapshot of [null,recent]){
 const result=assess({...scenario,recent:snapshot})
 const {score,terrain,quality,signals}=result
 assert.equal(signals.lifts,'High')
 assert.equal(signals.terrain,snapshot?'Medium':'Low')
 assert.deepEqual(terrain.names,['Chair 2'])
 assert.equal(report.openRuns.length,0)
 assert.equal(terrain.low,.75*terrain.runFit+.25*terrain.liftFit)
 assert.equal(Number(score),Math.round(quality.low*terrain.low*20)*5)
 assert(Number(score)>0)
 assert(assess({...scenario,recent:snapshot,hist:{...scenario.hist,rain:20}}).quality.low<=quality.low)
 console.log('TRACE 02:04',JSON.stringify({prior:!!snapshot,score,signals,quality:quality.low,runs:terrain.n,trailFit:terrain.runFit,liftFit:terrain.liftFit,terrain:terrain.low}))
}
const chair=scenario.ops.nextLifts.find(r=>r.l.shortName==='Chair 2')
const shared=assess({...scenario,ops:{...scenario.ops,nextLifts:[chair,{...chair,l:{...chair.l,id:'other'}}]}})
assert.equal(shared.terrain.n,new Set(chair.possible.map(t=>t.name)).size>1?2:1)
assert(assess({...scenario,view}).blocked)
assert.equal(assess({...scenario,ops:endOps,days:1}).terrain.low,assess(scenario).terrain.low)
