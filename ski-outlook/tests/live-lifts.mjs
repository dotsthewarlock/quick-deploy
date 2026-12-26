// Offline parser and presentation regression checks. No fixture is shipped to the UI.
import assert from 'node:assert/strict';
import {model,summaryLevels,levels} from '../lifts/live.mjs';
import {parse} from '../worker/lifts.mjs';
const now=Date.parse('2026-12-26T17:00:00Z'), date=new Date(now).toISOString();
for(let mask=1;mask<16;mask++){
 const chosen=levels.filter((_,i)=>mask&(1<<i));
 assert.deepEqual(summaryLevels(new Set([...chosen].reverse())),chosen.slice(-2));
}
const lift={id:1,name:'Quad',status:'Open',wait:0,start:'09:00',end:'16:00'};
const d={resort:'stowe',lifts:[{name:'Quad',sourceId:1,aliases:[],rideSec:300,
 incoming:[{trail:'a',confidence:'verified'},{trail:'b',confidence:'verified'}],
 outgoing:[{trail:'b',confidence:'verified'},{trail:'c',confidence:'inferred'}]}],
 trails:{a:{name:'A',level:'Green'},b:{name:'B',level:'Blue'},c:{name:'C',level:'Black'}}};
const trail=(name,level,open)=>({name,level,open});
const report=(resort,data)=>parse(resort,JSON.stringify(data),now);
const f=report('stowe',{time:now,lifts:[lift],trails:[trail('A','Green',true),trail('B','Blue',false),trail('C','Black',true)]});
const row=(feed=f,t=now)=>model(d,feed,t).rows[0];
assert.equal(row().wait,0);
assert.equal(row().incoming.count('Green'),1);
assert.equal(row().outgoing.count('Blue'),0);
assert.deepEqual(row().outgoing.open,[]);
assert.equal(row().outgoing.count('Black'),null);
assert.equal(row().rideSec,undefined);
assert.equal(row(null).status,'Unknown');
assert.equal(row({...f,lifts:[{...lift,id:9}]}).status,'Unknown');
assert.equal(row({...f,lifts:[{...lift,status:'Scheduled'}]}).wait,null);
assert.equal(row({...f,trailTime:now-7200001}).incoming.open.length,0);
assert.equal(row({...f,liftTime:now-7200001}).status,'Unknown');
assert.equal(row(f,now+600001).incoming.count('Green'),null);
assert.equal(row({...f,trails:[...f.trails,{name:'A',status:'Closed',level:'Green'}]}).incoming.count('Green'),null);
for(const state of ['Scheduled','On hold','Unknown','Delayed','Closed']){
 assert.deepEqual(row({...f,trails:[{name:'A',status:state,level:'Green'}]}).incoming.open,[]);
}
const vail={ResortId:36,IsSuccessful:true,Date:date,Lifts:[{Name:'Chair 2',Status:'Open',WaitTimeInMinutes:null}],GroomingAreas:[{Trails:[{Name:'T',IsOpen:true,Difficulty:'TerrainPark'}]}]};
const b=parse('brighton','FR.TerrainStatusFeed = {};\nFR.TerrainStatusFeed = '+JSON.stringify(vail)+';',now);
assert.equal(b.lifts[0].wait,null);
assert.equal(b.trails[0].level,'TerrainPark');
const t=report('tremblant',{id:1711,client:{id:837,active:true},lifts:[lift],trails:[{name:'A',status:'Scheduled'}]});
assert(t.retrievedOnly);
assert.equal(t.trails[0].status,'Scheduled');
const y=report('boyne',{name:'Boyne Mountain',liftsUpdated:date,trailsUpdated:null,facilities:{areas:{area:[{name:'Boyne Mountain',lifts:{lift:[lift]},trails:{trail:[{name:'A',difficultyIcon:'intermediate',status:'Open'}]}}]}}});
assert.equal(y.liftTime,now);
assert.equal(y.trailTime,null);
assert.equal(y.trails[0].level,'Blue');
assert.equal(y.lifts[0].wait,null);
console.log('Live lift checks passed');
