// Offline parser and presentation regression checks. No fixture is shipped to the UI.
import assert from 'node:assert/strict';
import {model,summaryLevels,levels} from '../lifts/live.mjs';
import {parse,mountain} from '../worker/lifts.mjs';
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
assert.equal(row({...f,trailTime:now-7200001}).incoming.open.length,1);
assert.equal(row({...f,liftTime:now-7200001}).status,'Open');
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
assert.equal(t.trailTime,null);
assert.deepEqual(t.trails,[]);
const telus=mountain({LastUpdate:'2026-12-26T11:30:00-0500',MountainAreas:[{Name:'North Side',Lifts:[{Name:'Quad',StatusEnglish:'scheduled',Hours:{Saturday:{Open:'8:30 AM',Close:'3:30 PM'}}}],Trails:['open','open_ski_school_only','upper_open','closed'].map((StatusEnglish,i)=>({Name:'ABCD'[i],StatusEnglish,Difficulty:'Difficult'}))}]},now);
assert.equal(telus.lifts[0].start,'08:30');
assert.equal(telus.lifts[0].end,'15:30');
assert.equal(telus.lifts[0].status,'Scheduled');
assert.equal(telus.liftTime,now-1800000);
assert.equal(telus.trails.filter(x=>x.status==='Open').length,1);
assert(telus.trails[1].restricted&&telus.trails[2].partial);
const y=report('boyne',{name:'Boyne Mountain',liftsUpdated:date,trailsUpdated:null,facilities:{areas:{area:[{name:'Boyne Mountain',lifts:{lift:[lift]},trails:{trail:[{name:'A',difficultyIcon:'intermediate',status:'Open'}]}}]}}});
assert.equal(y.liftTime,now);
assert.equal(y.trailTime,null);
assert.equal(y.trails[0].level,'Blue');
assert.equal(y.lifts[0].wait,null);

assert.equal(row({...f,liftTime:now-600001}).wait,null);
assert.equal(row({...f,trailTime:now-86400000}).incoming.count('Green'),null);
assert.equal(row({...f,liftTime:now-86400000}).status,'Unknown');
const at=(hhmm,feed=f)=>{
 const checked=Date.parse('2026-12-26T'+hhmm+':00-05:00');
 return model({...d,resort:feed.resort},{...feed,checked},checked);
};
assert.equal(at('16:00').rows[0].status,'Closed');
assert.equal(at('15:59').rows[0].status,'Open');
assert.equal(at('16:01',{...f,lifts:[{...lift,status:'Scheduled'}]}).rows[0].status,'Scheduled');
const midnight=Date.parse('2026-12-27T00:00:00-05:00');
assert.equal(row({...f,checked:midnight,liftTime:midnight-1000},midnight).status,'Unknown');
const evening={...f,resort:'boyne',operations:{status:'Open',end:'21:00'},
 lifts:[{...lift,end:'21:00',night:'Open'}],trails:f.trails.map(t=>({...t,night:'Open'}))};
assert.equal(at('17:00',evening).rows[0].status,'Open');
assert.equal(at('17:00',evening).rows[0].incoming.count('Green'),1);
assert.equal(at('21:00',evening).rows[0].status,'Closed');
const nightClosed={...evening,lifts:[{...evening.lifts[0],night:'Closed'}]};
assert.equal(at('16:59',nightClosed).rows[0].status,'Open');
assert.equal(at('17:00',nightClosed).rows[0].status,'Closed');
assert.equal(at('17:00',{...evening,operations:null}).rows[0].status,'Unknown');
assert.equal(at('17:00',{...evening,lifts:[{...evening.lifts[0],status:'Scenic Only'}]}).rows[0].status,'Scenic Only');
assert.equal(at('17:00',{...evening,trails:evening.trails.map(t=>({...t,night:'Closed'}))}).rows[0].incoming.count('Green'),0);
assert.equal(row({...f,trails:f.trails.map(t=>({...t,restricted:true}))}).incoming.open.length,0);
const duplicate={...f,lifts:[lift,{...lift}],trails:[...f.trails,...f.trails]};
assert.equal(row(duplicate).incoming.count('Green'),1);
assert.equal(row(duplicate).status,'Open');
assert.equal(row({...f,lifts:[lift,{...lift,status:'Closed'}]}).status,'Unknown');
assert.equal(row({...f,trails:[{...f.trails[0],partial:true}]}).incoming.count('Green'),null);
assert.equal(row({...f,liftTime:now+60001}).status,'Unknown');
assert.equal(row({...f,trailTime:now-86400000}).status,'Open');
assert.equal(row({...f,liftTime:now-86400000}).incoming.count('Green'),1);
assert.equal(at('17:00',{...evening,operations:{status:'Closed',end:'21:00'}}).rows[0].status,'Closed');
assert.equal(at('16:30',{...evening,operations:{status:'Open',nightStart:'16:30',nightEnd:'21:00'}}).night,true);
assert.equal(at('17:00',{...evening,operations:{status:'Open',end:'16:30'}}).night,false);
assert.equal(at('17:00',{...evening,trails:evening.trails.map(t=>({...t,night:'Unknown'}))}).rows[0].incoming.count('Green'),null);
console.log('Live lift checks passed');
