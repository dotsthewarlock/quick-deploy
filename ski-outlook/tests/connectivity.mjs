import assert from 'node:assert/strict'
import fs from 'node:fs'
import {registry} from '../preview/connections.mjs'
import {inventory} from '../preview/inventory.mjs'
import {validate} from '../preview/validate.mjs'
import {model,levels} from '../preview/live.mjs'
import {RES,terrainFit} from '../preview/engine.mjs'
const read=p=>JSON.parse(fs.readFileSync(new URL(p,import.meta.url)))
const ids=read('identities.json')
const now=Date.parse('2026-12-27T17:00:00Z')
const data=k=>inventory(k,RES)||read('../data/lifts/'+k+'.json')
function fixture(k){
 const entry=([id,name])=>({id,name,status:'Open'})
 return {resort:k,checked:now,liftTime:now,trailTime:now,
  operations:{status:'Open',start:'08:00',end:'16:00'},
  lifts:ids[k].lifts.map(x=>({...entry(x),start:'08:00',end:'16:00'})),
  trails:ids[k].trails.map(x=>({...entry(x),level:'Green'}))}
}
const total={inventory:0,excluded:0,matched:0,both:0}
assert.deepEqual(Object.keys(RES).sort(),Object.keys(registry).sort())
assert.equal(Object.keys(RES).length,10)
for(const k in RES){
 const d=data(k), f=fixture(k), area=registry[k]
 const {links,issues}=validate(d,f)
 const state=model(d,f,now)
 assert.equal(issues.length,k==='brighton'?9:0,k+' '+issues.join(', '))
 assert(issues.every(s=>s.endsWith('missing or conflicting lift')))
 assert.deepEqual(Object.keys(area.lifts).sort(),d.lifts.map(l=>l.id).sort())
 const counts={inventory:d.lifts.length,excluded:0,matched:0,both:0}
 for(const l of d.lifts){
  const v=area.lifts[l.id],link=links.get(l.id),row=state.rows.find(r=>r.l.id===l.id)
  assert.equal(v.name,l.name)
  if(link.lift)counts.matched++
  if(l.role==='transport')counts.excluded++
  if(v.in.state==='verified'&&v.out.state==='verified')counts.both++
  for(const dir of ['in','out']){
   const {state:s,edges,reason}=v[dir]
   const expected=edges.filter(e=>e.state==='verified')
   assert.equal(s,l.role==='transport'?'excluded':expected.length?'verified':edges.length?'provisional':'unresolved')
   assert(reason||edges.length)
   for(const e of edges)assert(e.evidence&&['verified','provisional'].includes(e.state))
   const display=row[dir==='in'?'incoming':'outgoing'].open
   assert.equal(display.length,link.lift?expected.filter(e=>e.trail&&!e.physicalOnly).length:0,k+' '+l.name+' '+dir)
   if(s==='excluded')continue
   const field=dir+'_'+s
   counts[field]=(counts[field]||0)+1
   if(expected.some(e=>e.kind==='base'))counts.base=(counts.base||0)+1
   if(expected.some(e=>e.trail))counts[dir+'Named']=(counts[dir+'Named']||0)+1
   if(display.length)counts[dir+'Bound']=(counts[dir+'Bound']||0)+1
  }
 }
 console.log(k,JSON.stringify(counts))
 for(const [key,n] of Object.entries(counts))total[key]=(total[key]||0)+n
 for(const feed of [{...f,checked:now-660000},{...f,retrievedOnly:true},{...f,liftTime:now-86400000},{...f,trailTime:now-86400000}]){
  const x=model(d,feed,now)
  assert(!x.terrain&&x.rows.every(r=>!r.incoming.open.length&&!r.outgoing.open.length))
 }
}
console.log('TOTAL',JSON.stringify(total))
assert.equal(total.inventory,214)
assert.equal(total.excluded,6)
assert.equal(total.matched,205)
for(const dir of ['in','out'])assert.equal(['verified','provisional','unresolved'].reduce((a,s)=>a+(total[dir+'_'+s]||0),0),208)
function get(f,id){return model(data(f.resort),f,now).rows.find(r=>r.l.id===id)}
for(const [k,id,dir,via,target] of [['tremblant','flying','incoming',1042,'Flying Mile Bas'],['okemo','3614','outgoing',3686,'Fast Lane']]){
 for(const change of [{status:'Closed'},{partial:true},{restricted:true},{id:-1},{name:'changed'}]){
  const f=fixture(k),has=()=>get(f,id)[dir].open.some(t=>t.name===target)
  assert(has());Object.assign(f.trails.find(t=>t.id===via),change);assert(!has())
 }
}
for(const change of [{status:'Closed'},{status:'Scheduled'},{id:-1},{name:'changed'}]){
 const f=fixture('stowe'),l=f.lifts.find(t=>t.id===3979)
 assert(get(f,'sunrise').outgoing.open.length)
 Object.assign(l,change)
 assert(!get(f,'sunrise').outgoing.open.length)
}
for(const key of ['lifts','trails']){
 const f=fixture('stowe')
 f[key].push({...f[key].find(x=>x.name===(key==='lifts'?'Sunrise Lift':'North Slope'))})
 assert(!get(f,'sunrise').outgoing.open.length)
}
const dv=fixture('deervalley')
dv.trails.find(t=>t.id===6154).status='Closed'
assert.equal(get(dv,'984').incoming.open[0].name,'Daylight')
assert.equal(get(dv,'984').outgoing.open.length,0)
const b=fixture('boyne')
assert(!get(b,'mountain').outgoing.open.some(t=>t.name==='Deer Run'))
for(const t of b.trails)t.status=['Deer Run',"Kircher's Corner"].includes(t.name)?'Open':'Closed'
const fit=()=>terrainFit(model(data('boyne'),b,now).terrain,['Green']).mode
assert.equal(fit(),'Runs + lifts')
b.trails.find(t=>t.name==="Kircher's Corner").status='Closed'
assert.equal(fit(),'Runs only')
for(let mask=1;mask<16;mask++){
 const selection=levels.filter((_,i)=>mask&(1<<i))
 const counts=selection.map(k=>({k,n:4,total:20,lifts:new Map([[1,'Open'],[2,'Closed'],[3,'Open']])}))
 assert.equal(terrainFit({counts},selection).factor,.75*.75+.25*(2/3))
 counts[0].lifts=null
 assert.equal(terrainFit({counts},selection).factor,.75)
}
