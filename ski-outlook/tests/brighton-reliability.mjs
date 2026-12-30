import assert from 'node:assert/strict'
import {project} from '../preview/prediction.mjs'
import {remember} from '../preview/session.mjs'
import fs from 'node:fs'
import {parse} from '../worker/lifts.mjs'
import {priority} from '../preview/decision.mjs'
import {model,filtersFor,byService,summaryLevels} from '../preview/live.mjs'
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
assert.equal(assess({...dawn,ops:endOps,recent,days:1}).terrain.names.length,1)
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
// Focused Brighton selector checks. Keep the mobile and fixture checks focused on service classification.
assert.deepEqual(filtersFor('brighton'),['Carpet','Green','Blue','Black','DoubleBlack'])
assert(!filtersFor('vail').includes('Carpet'))
assert.deepEqual(summaryLevels(new Set(['Carpet','Green','Blue'])),['Carpet','Green','Blue'])
const select=(chosen,nextLifts=scenario.ops.nextLifts)=>assess({...scenario,chosen,ops:{...scenario.ops,nextLifts}})
const carpet=scenario.ops.nextLifts.find(r=>r.l.id==='carpet-10')
const chair=scenario.ops.nextLifts.find(r=>r.l.id==='chair-2')
assert(carpet.possible.some(t=>t.name==='Flatiron'&&t.level==='Carpet'&&t.grade==='Green'))
assert.deepEqual(select(['Carpet']).terrain.names,['Carpet 10'])
assert.equal(select(['Green']).score,null)
assert.deepEqual(select(['Green','Blue']).terrain.names,['Chair 2'])
assert.deepEqual(select(['Carpet','Green','Blue']).terrain.names,['Carpet 10','Chair 2'])
assert.equal(select(['Green','Black']).score,null)
assert.equal(select(['Green','Blue']).score,select(['Green','Blue'],[chair]).score)
assert.equal(report.openRuns.length,0)
const named={name:'Shared',level:'Green'}
const pair=[carpet,chair].map(r=>({...r,possible:[byService(named,r.l)]}))
const both=select(['Carpet','Green'],pair)
assert.equal(both.terrain.n,select(['Carpet'],pair).terrain.n)
assert.equal(both.score,select(['Green','Carpet'],pair.reverse()).score)
assert.equal(both.terrain.value,.75*both.terrain.runFit+.25*both.terrain.liftFit)
assert.deepEqual(select(['Green'],pair).terrain.names,['Chair 2'])
const item={l:carpet.l,status:'Open',outgoing:{open:[byService(named,carpet.l)]}}
assert(priority(item,new Set(['Carpet'])).recommended)
assert(!priority(item,new Set(['Green'])).recommended)
assert.equal(named.level,'Green')
console.log('PASS independent Carpet, Green, default exclusion, shared route dedup, priority and 75/25')

import {tripClimate} from '../preview/engine.mjs'
const origin=Date.parse('2026-12-29T17:44Z')
const climateFor=(days,saved)=>tripClimate('brighton',new Date(origin+days*86400000).toISOString().slice(0,10),days,saved,origin)
assert.equal(climateFor(7),null)
assert.equal(tripClimate('stowe','2027-02-13',46),null)
assert.ok(tripClimate('brighton','2027-01-01',30))
for(const [days,w] of [[8,1-.75/7],[14,.25],[15,.125],[16,0]])assert.equal(climateFor(days).weight,w)
for(const [days,index] of [[46,81],[53,71],[60,69]]){
 const climate=climateFor(days)
 const request={...input,days,climate}
 const result=assess(request)
 console.log('February',days,result.index,result.reason)
 assert.equal(result.index,index)
 assert.equal(result.score,null)
 assert.equal(result.confidence,'Low')
 assert.equal(assess({...request,plan:{operations:{status:'Closed'}}}).score,'0')
 assert.equal(assess({...request,view:{scheduled:true,counts:[{k:'Blue',n:0,total:3}]}}).score,'0')
 const scheduled=assess({...request,view:{scheduled:true,counts:[{k:'Blue',n:2,total:3}],notice:'Reduced operations'}})
 assert.match(scheduled.reason,/Reduced operations/)
 assert.equal(scheduled.score,String(Math.round(20*climate.value*scheduled.terrain.value)*5))
}
for(const [days,kind,start,limit] of [[46,'weekly','2027-02-08',10],[53,'monthly','2027-02-01',5]]){
 const row={received:origin,rows:[{t:[start],a:[[20],[0],[0]]}]}
 const plain=climateFor(days)
 assert.ok(Math.abs(plain.value-climateFor(days,{[kind]:row}).value-limit/100)<1e-9)
 assert.deepEqual(climateFor(days,{[kind]:{...row,received:origin-40*86400000}}),plain)
}
console.log('PASS Brighton climate fallback, seasonal bounds, schedules and closures')
