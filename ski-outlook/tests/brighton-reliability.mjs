import assert from 'node:assert/strict'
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
const inferred=x=>m(x).rows.filter(r=>r.presumedOff).length
assert.equal(inferred(f),9)
assert.equal(inferred(parseFeed(labels.replace('25','26'))),9)
assert.equal(m(f).health,'Reconciled')
assert.equal(m(f).rows.filter(r=>r.status==='Open').length,3)
const zero=structuredClone(payload)
zero.Lifts.forEach(l=>l.Status='Closed')
zero.GroomingAreas[0].Trails.forEach(t=>t.IsOpen=false)
const closed=parseFeed('0 / 12 Lifts Open 0 / 25 Trails Open',zero)
assert.equal(inferred(closed),9)
assert.equal(m(closed).rows.filter(r=>r.status==='Closed').length,3)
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
assert.equal(present(base,missing,0).score,null)
assert.equal(present(base,assess({days:1,view:{scheduled:true,closed:true}}),1).score,null)
assert.equal(present(base,{low:25,high:35,score:'25–35'},0).high,3)
console.log('PASS Brighton totals, conflicts, freshness, explicit vs inferred, live vs scheduled, fallback, closure, temperature isolation')
