import assert from 'node:assert/strict'
import fs from 'node:fs'
import {parse} from '../worker/lifts.mjs'
import {influence,project,conditions} from '../preview/prediction.mjs'
import {RES,applyOperations,daynum,terrainFit} from '../preview/engine.mjs'
import {inventory} from '../preview/inventory.mjs'
import {model,tripTerrain} from '../preview/live.mjs'
const read=p=>JSON.parse(fs.readFileSync(new URL(p,import.meta.url)))
const ids=read('identities.json')
const now=Date.parse('2026-12-27T17:00:00Z')
const day=d=>new Date(now+86400000*d).toISOString().slice(0,10)
const today=day(0),green=['Green']
const data=k=>inventory(k,RES)||read('../data/lifts/'+k+'.json')
const report=k=>({resort:k,checked:now,liftTime:now,trailTime:now,
 operations:{status:'Open',start:'08:00',end:'16:00'},
 lifts:ids[k].lifts.map(([id,name])=>({id,name,status:'Open',start:'08:00',end:'16:00'})),
 trails:ids[k].trails.map(([id,name],i)=>({id,name,status:i<3?'Open':'Closed',level:'Green'}))})
const weather={value:80,kind:'forecast'}
function score(days,v,base=weather){
 return applyOperations(base,{days,date:day(days)},v,green)
}
const counts=[{k:'Green',n:4,total:20,lifts:new Map([[1,'Open'],[2,'Closed']])}]
const source={counts}
const factor=.75*.75+.25*.5
assert.equal(terrainFit(source,green).factor,factor)
for(const [days,w] of [[0,1],[1,.8],[2,.6],[3,.6],[4,.3],[7,.3],[8,.1],[14,.1],[15,0],[30,0]]){
 assert.equal(influence(days),w)
 const v=days?{counts,date:day(days),estimated:true}:source
 const base={...weather,kind:days>7?'blend':'forecast'}
 assert.equal(score(days,v,base).value,80*(1-w*(1-factor)))
 if(days)assert.equal(score(days,{...v,date:today},base).value,80)
}
assert.equal(influence(-1),0)
assert.equal(daynum('2027-01-01')-daynum(today),5)
assert.equal(score(1,{date:day(1),estimated:true,counts:[{...counts[0],n:0}]}).blocked,undefined)
const d=data('stowe'),feed=report('stowe'),live=model(d,feed,now)
function view(n,f=feed,s=model(d,f,now),lesson=null){
 const exact=tripTerrain(d,f,s,day(n),today,now)
 return project(d,f,s,day(n),n,exact,lesson,now)
}
assert.equal(view(0,feed,live),live.terrain)
assert(view(1).estimated)
for(const patch of [{checked:now-601000},{liftTime:now-7201000},{trailTime:now-7201000},
 {retrievedOnly:true},{resort:'vail'},{trails:[]},{lifts:[]}]){
 assert.equal(view(1,{...feed,...patch}),null)
}
for(const patch of [{night:true},{pre:true},{terrain:{closed:true}}])assert.equal(view(1,feed,{...live,...patch}),null)
const plan=n=>({confirmed:true,date:day(n),resort:'stowe',checked:now})
const scheduled=p=>({...feed,schedules:[p]})
const closed={...plan(16),operations:{status:'Closed'}}
assert(score(16,view(16,scheduled(closed)),{value:null,kind:'missing'}).blocked)
assert(view(1,scheduled(closed)).estimated)
for(const patch of [{resort:'vail'},{confirmed:false},{checked:0},{date:today}]){
 assert.equal(view(16,scheduled({...closed,...patch})),null)
}
const reduced={...plan(10),operations:{status:'Reduced',start:'10:00',end:'13:00'},
 lifts:feed.lifts.map(l=>({...l,status:'Scheduled'})),
 trails:feed.trails.map(t=>({...t,status:t.status==='Open'?'Scheduled':'Closed'}))}
const dated=view(10,scheduled(reduced))
assert(dated.scheduled&&dated.counts)
assert.equal(score(10,dated).value,80*terrainFit(dated,green).factor)
assert.match(score(10,dated).reason,/Reduced operations.*10:00/)
assert(score(10,view(10,scheduled(reduced),live,{start:'13:00',end:'14:00'})).blocked)
const partial=score(10,view(10,scheduled({...reduced,trails:[]})))
assert.equal(partial.value,80)
assert.match(partial.reason,/Reduced operations/)
const raw={ResortId:36,IsSuccessful:true,Date:now,Lifts:[{Name:'Chair',Status:'Open'}],
 GroomingAreas:[{Trails:[{Name:'Test',IsOpen:true,IsGroomed:true}]}]}
const readRaw=()=>parse('brighton','FR.TerrainStatusFeed = '+JSON.stringify(raw)+';',now)
assert.equal(readRaw().context.groomed,1)
raw.GroomingAreas[0].Trails[0].IsGroomed='yes'
assert.equal(readRaw().context,undefined)
const map=parse('tremblant',JSON.stringify({id:1711,client:{id:837,active:true},lifts:[{name:'Lift',status:'Open'}],
 trails:[{snowmaking:true,groomed:false}]}),now)
assert.match(conditions(map,{valid:true}),/Map report.*Snowmaking/)
assert.equal(conditions(map,{valid:false}),'')
assert.deepEqual(view(1,{...feed,context:{snowmaking:8,groomed:5}}),view(1))
let eligible=0
for(const k in ids){
 const f=report(k),r=data(k),s=model(r,f,now)
 const pred=project(r,f,s,day(1),1,null,null,now)
 if(k==='brighton')assert.equal(pred,null)
 else{
  assert(pred?.estimated,k)
  assert.equal(score(1,pred).mode,'Estimated',k)
  eligible++
 }
}
assert.equal(eligible,9)
console.log('PASS 10 resorts, 9 complete / Brighton fallback, all decay boundaries, dated exceptions, context isolation')
