import assert from 'node:assert/strict'
import {project} from '../preview/prediction.mjs'
import {remember} from '../preview/session.mjs'
import fs from 'node:fs'
import {parse} from '../worker/lifts.mjs'
import {model} from '../preview/live.mjs'
import {operations} from '../preview/evidence.mjs'
import {assess} from '../preview/skiability.mjs'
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
assert.equal(assess({days:1,chosen:['Blue']}).score,null)
assert.equal(assess({days:0,chosen:['Blue']}).score,null)
// Evening report: the live list is closed. Only tomorrow can infer from hours.
const evening=Date.parse('2026-12-29T03:00Z')
const after={...f,lifts:closed.lifts,totals:{...f.totals,lifts:closed.totals.lifts},
 checked:evening,liftTime:evening,trailTime:evening}
const night=model(d,after,evening)
const forecast=operations(after,night,evening)
assert.equal(night.rows.filter(r=>r.status==='Open').length,0)
assert.equal(forecast.nextLifts.filter(x=>x.expected).length,3)
assert.equal(assess({days:0,ops:forecast,chosen:['Blue']}).score,null)
const input={days:1,ops:forecast,chosen:['Blue'],snow:{base:40},hist:{hours:168,thaw:0,rain:0,totals:[0,0,0]}}
const estimate=assess(input)
assert.equal(estimate.mode,'Estimate')
assert.deepEqual(estimate.terrain.names,['Chair 2'])
assert(assess({...input,days:2}).terrain.value<estimate.terrain.value)
for(const start of [null,'22:00','bad']){
 const x={...after,lifts:after.lifts.map(l=>l.id===3299?{...l,start}:l)}
 const changed=assess({...input,ops:operations(x,model(d,x,evening),evening)})
 assert.equal(changed.score,null)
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
assert(cold.score&&cold.mode==='Estimate'&&Number(cold.score)>0&&cold.signals.lifts==='High'&&cold.signals.terrain==='Low')
const recent=remember(ops,null,now)
assert(recent&&remember(dawn.ops,recent,at)===recent)
assert.equal(remember(null,recent,now+37*3600000),null)
const warm=assess({...dawn,recent})
assert(Number(warm.score)>=Number(cold.score))
const last={...closed,checked:evening,liftTime:evening,trailTime:evening}
const endOps=operations(last,model(d,last,evening),evening)
assert(endOps.ended)
assert.equal(assess({...dawn,ops:endOps,recent,days:1}).terrain.names.length,2)
assert(assess({...dawn,view:{scheduled:true,closed:true},recent}).blocked)
const unknown={...overnight,lifts:overnight.lifts.map(l=>({...l,status:'Unknown'})),trails:overnight.trails.map(t=>({...t,status:'Unknown'}))}
assert(model(d,unknown,at).rows.every(r=>r.status==='Closed'))
assert.equal(model(d,{...unknown,totals:f.totals},at).nextLifts,null)
assert.equal(assess({...dawn,ops}).mode,'Live')
console.log('PASS 01:44 ET synthetic replay, cold',cold.score,'recent',warm.score,'live, closed, rollover, conflicts and diminishing returns')

// 02:04 ET recorded operating state. Approximate weather inputs: constant
// peak gust, no recent replenishment and refreeze. No raw hourly archive.
const stamp=Date.parse('2026-12-29T07:04Z')
const replay={...overnight,checked:stamp,liftTime:stamp,trailTime:stamp}
const report=model(d,replay,stamp)
const scenario={...dawn,ops:operations(replay,report,stamp),snow:{...dawn.snow,surface:'wet snow'},
 hist:{...dawn.hist,refreeze:true,hours:150},metrics:{visibilityCount:1,points:{wind:-6.25,cold:0,fog:0}}}
const levels=['Green','Blue','Black','DoubleBlack']
const score=x=>Number(assess(x).score)
const earlyOps=scenario.ops
const opening={...earlyOps,pre:false,beforeHours:false,clock:'09:04'}
const sessions=[scenario,{...scenario,ops:opening},{...scenario,ops},{...scenario,days:1,ops:endOps}]
for(let mask=1;mask<16;mask++){
 const chosen=levels.filter((_,i)=>mask&(1<<i))
 for(const source of sessions){
  const x={...source,chosen},a=assess(x)
  assert.notEqual(a.mode,'Weather only')
  assert.equal(assess({...x,view}).score,'0')
  if(source.ops===ops&&!chosen.includes('Blue'))assert.equal(a.score,'0')
  if(source.ops!==ops&&chosen.some(k=>['Green','Blue'].includes(k)))assert(Number(a.score)>0)
  if(a.terrain){
   assert.equal(a.terrain.value,.75*a.terrain.runFit+.25*a.terrain.liftFit)
   assert.equal(Number(a.score),Math.round(20*a.quality.value*a.terrain.value)*5)
  }
  assert.equal(assess({...x,chosen:[...chosen].reverse()}).score,a.score)
  assert.equal(assess({...x,metrics:{...x.metrics,visibilityCount:0}}).score,a.score)
  assert(score({...x,hist:{...x.hist,rain:20}})<=score(x))
  assert(score({...x,snow:{...x.snow,base:60}})>=score(x))
  const {nextLifts,runs}=x.ops
  for(const lost of nextLifts.filter(r=>r.expected)){
   const reduced=nextLifts.filter(r=>r!==lost)
   assert(score({...x,ops:{...x.ops,nextLifts:reduced}})<=score(x))
  }
  const shuffled=[...nextLifts].reverse().map(r=>({...r,possible:[...r.possible,...r.possible].reverse()}))
  assert.equal(assess({...x,ops:{...x.ops,nextLifts:shuffled,runs:[...runs,...runs]}}).score,a.score)
  for(const t of runs)assert(score({...x,ops:{...x.ops,runs:runs.filter(y=>y!==t)}})<=score(x))
 }
}
for(const chosen of [['Green','Blue'],['Green','Black'],['Black']]){
 for(const snapshot of [null,recent]){
  const result=assess({...scenario,chosen,recent:snapshot})
  console.log('TRACE 02:04',JSON.stringify({chosen,prior:!!snapshot,score:result.score,conditions:result.quality?.value,terrain:result.terrain}))
 }
}
const mixed=assess({...scenario,chosen:['Green','Black']})
assert.deepEqual(mixed.terrain.names,['Carpet 10'])
assert(score(scenario)>=Number(mixed.score))
assert.equal(assess({...scenario,chosen:['Black']}).score,null)
assert.equal(report.openRuns.length,0)
assert.equal(assess({...scenario,lesson:{start:'21:00',end:'22:00'}}).score,null)
assert.equal(assess({...scenario,chosen:['Green'],plan:{lifts:[{name:'Carpet 10',status:'Closed'}]}}).score,null)
assert.equal(assess({...scenario,ops:opening}).score,assess(scenario).score)
assert.equal(assess({...scenario,days:1,ops:endOps}).terrain.value,assess(scenario).terrain.value)
assert.equal(assess({...scenario,ops:{...ops,runs:[]}}).score,'0')
console.log('PASS 15 selections x pre-opening, reporting lag, live, next session, 75/25 and invariants')
