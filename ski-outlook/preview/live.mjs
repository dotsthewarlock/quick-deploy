export const levels=['Green','Blue','Black','DoubleBlack'];
export const summaryLevels=selected=>levels.filter(k=>selected.has(k)).slice(-2);
const key=s=>s.normalize('NFC').trim().replace(/[’‘]/g,"'").replace(/\s+/g,' ').toLowerCase();
const fresh=(time,now,minutes)=>Number.isFinite(time)&&time<=now+60000&&time>=now-minutes*60000;

function index(rows,fields,byId=false){
 const map=new Map();
 for(const row of rows){
  const k=byId&&Number.isInteger(row.id)?row.id:key(row.name),prev=map.get(k);
  if(!map.has(k))map.set(k,row);
  else if(!prev||fields.some(f=>prev[f]!==row[f]))map.set(k,null);
 }
 return map;
}
// Preview corrections to the shared Boyne inventory. Winter map, summit by
// SkyBridge (25), and Boyne's Dec 26 opening report. No inferred return links.
function boyneInventory(data){
 const trails={...data.trails,pierson:{name:'Pierson',level:'Blue',source:'map'}};
 const lifts=data.lifts.map(l=>{
  if(l.id==='alpine')return {...l,incoming:l.incoming.filter(e=>e.trail!=='deer-run'),outgoing:l.outgoing.filter(e=>e.trail!=='deer-run')};
  if(l.id!=='mountain')return l;
  const summit=['pierson','kirchers-corner'].map(trail=>({trail,confidence:'verified'}));
  return {...l,outgoing:[...l.outgoing,...summit]};
 });
 return {...data,trails,lifts};
}
// Only explicit open records qualify. No stale, inferred or unmapped connections.
export function model(data,feed,now=Date.now()){
 if(data.resort==='boyne')data=boyneInventory(data);
 const timeZone=data.tz||'America/Toronto';
 const localDay=n=>new Date(n).toLocaleDateString('en-CA',{timeZone});
 const boyne=['boyne','highlands'].includes(data.resort);
 const valid=feed?.resort===data.resort && fresh(feed.checked,now,10);
 const day=localDay(now);
 const published=t=>valid&&Number.isFinite(t)&&t<=now+60000;
 const current=t=>published(t)&&localDay(t)===day&&(boyne||localDay(feed.checked)===day);
 const liftFresh=!!current(feed?.liftTime),trailFresh=!!current(feed?.trailTime);
 const clock=new Date(now).toLocaleTimeString('en-GB',{timeZone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 const lifts=index(liftFresh?feed.lifts:[],['id','status','start','end','wait','night']);
 const ops=feed?.operations;
 // ReportPal retains the preceding session's statuses overnight. Use the
 // published operating window for closure only; never carry open records forward.
 const yesterday=new Date(Date.parse(day+'T00:00:00Z')-86400000).toISOString().slice(0,10);
 const recent=t=>published(t)&&[day,yesterday].includes(localDay(t));
 const schedule=boyne&&[feed?.liftTime,feed?.trailTime].some(recent)&&ops?.start&&ops?.end&&ops.start<ops.end;
 const close=schedule?[ops.end,ops.nightEnd].filter(Boolean).sort().at(-1):null;
 const before=schedule&&clock<ops.start;
 const gap=schedule&&ops.nightStart&&clock>=ops.end&&clock<ops.nightStart;
 const ended=boyne&&(before||gap||(schedule&&(liftFresh||trailFresh)&&clock>=close)||((liftFresh||trailFresh)&&ops?.status==='Closed'));
 const awaiting=before&&(!liftFresh||!trailFresh);
 // Evening sessions require a current-day extended lift schedule and an explicit night flag.
 const evening=boyne&&clock>=(ops?.nightStart||'17:00');
 const night=evening&&!ended&&liftFresh&&ops?.status==='Open'&&clock<(ops.nightEnd||ops.end)&&[...lifts.values()].some(l=>l?.night==='Open'&&l.status!=='Scenic Only'&&l.start<=clock&&l.end>clock);
 function session(record){
  if(ended)return 'Closed';
  if(!record)return 'Unknown';
  if(['Scenic Only','On hold','Delayed'].includes(record.status))return record.status;
  if(evening){
   if(record.night==='Closed'||record.status==='Closed')return 'Closed';
   if(!night||record.night!=='Open')return 'Unknown';
  }
  return record.status;
 }
 const trails=index(trailFresh?feed.trails:[],['name','status','level','night','restricted','partial'],!!data.tz);
 const openTrail=t=>t&&!t.restricted&&!t.partial&&session(t)==='Open';
 const support=new Map();
 const rows=data.lifts.map(l=>{
  const keys=[l.name,...l.aliases].map(key).filter(k=>lifts.has(k));
  const candidate=keys.length===1?lifts.get(keys[0]):null;
  const live=candidate&&(!l.sourceId||candidate.id===l.sourceId)?candidate:null;
  let status=session(live);
  if(status==='Open'&&live.start&&clock<live.start)status='Scheduled';
  if(status==='Open'&&live.end&&clock>=live.end)status='Closed';
  const wait=status==='Open'&&fresh(feed.liftTime,now,10)&&Number.isFinite(live.wait)?live.wait:null;
  const hours=live?.start&&live.end&&live.start<live.end?[live.start,live.end]:null;
  function direction(edges){
   const open=[],known=new Set(),unknown=new Set();
   for(const e of edges){
    if(e.confidence!=='verified')continue;
    const t=data.trails[e.trail];
    const record=trails.get(t.sourceId??key(t.name));
    if(record&&key(record.name)!==key(t.name))continue;
    const level=record?.level??(data.resort==='tremblant'?t.level:null);
    if(!record||!levels.includes(level)||record.restricted||record.partial||!['Open','Closed'].includes(session(record))){
     if(t.level)unknown.add(t.level);
     continue;
    }
    known.add(level);
    if(openTrail(record)){
     open.push({name:record.name,level});
     // Direct evidence only. A closed supporting lift still belongs in the denominator.
     if(edges===l.outgoing&&l.role!=='transport'&&status!=='Scenic Only'){
      if(!support.has(record))support.set(record,new Map());
      support.get(record).set(l.id,status);
     }
    }
   }
   function count(level){
    const n=open.filter(t=>t.level===level).length;
    return n||((known.has(level)&&!unknown.has(level))?0:null);
   }
   return {open,count};
  }
  return {l,status,wait,hours,incoming:direction(l.incoming),outgoing:direction(l.outgoing)};
 });
 // Deer Run is connected, not a direct Out. Boyne FAQ (Uphill Policy)
 // corroborates the summit link. Require the open Kircher's Corner connector.
 if(data.resort==='boyne'){
  const connector=trails.get(key(data.trails['kirchers-corner'].name));
  const deer=trails.get(key(data.trails['deer-run'].name));
  const mountain=support.get(connector)?.get('mountain');
  if(mountain&&openTrail(deer)&&deer.level==='Green')support.set(deer,new Map([['mountain',mountain]]));
 }
 const n=status=>rows.filter(r=>r.status===status).length;
 const parts=[];
 if(ended)parts.push(awaiting?'Closed · Awaiting morning report':'Closed');
 else if(boyne&&valid&&(!liftFresh||!trailFresh))parts.push('Awaiting current report');
 if(night)parts.push('Night skiing');
 if(liftFresh&&!ended){
  parts.push(n('Open')+' open');
  if(n('Scheduled'))parts.push(n('Scheduled')+' scheduled');
  if(n('Scenic Only'))parts.push(n('Scenic Only')+' scenic');
  if(n('Unknown'))parts.push(n('Unknown')+' unconfirmed');
 }
 if(trailFresh&&!ended&&(!evening||night)){
  const records=[...trails.values()].filter(Boolean);
  const publicRuns=records.filter(openTrail);
  if(['deervalley','tremblant'].includes(data.resort)){
   parts.push(publicRuns.filter(t=>levels.includes(t.level)).length+' public runs');
  }else parts.push(publicRuns.length+' trails open');
 }
 if(feed?.retrievedOnly)parts.push('Partial map · trail access unavailable');
 const excluded=trailFresh?[...trails.values()].filter(t=>t&&(t.restricted||t.partial||t.level==='TerrainPark'&&openTrail(t))):[];
 // Full published inventory sizes from the December audit. Fail safely on truncated reports.
 const records=[...trails.values()];
 const ski=rows.filter(r=>r.l.role!=='transport');
 const inHours=ski.some(r=>r.hours&&r.hours[0]<=clock&&clock<r.hours[1]);
 const active=boyne?schedule&&!before&&!gap&&clock<close:inHours;
 const complete=liftFresh&&trailFresh&&!feed.retrievedOnly&&feed.lifts.length===rows.length&&
  !n('Unknown')&&trails.size>=trailMinimum[data.resort]&&records.every(Boolean);
 let terrain=null;
 if(active&&liftFresh&&boyne&&ops.status==='Closed')terrain={closed:true};
 else if(active&&complete&&(!evening||night||ski.every(r=>r.status==='Closed')&&feed.lifts.every(l=>l.status==='Closed'))){
  if(ski.every(r=>r.status==='Closed'))terrain={closed:true};
  else if(ski.some(r=>r.status==='Open'&&r.hours&&r.hours[0]<=clock&&clock<r.hours[1])&&
          (!boyne||ops.status==='Open'&&(!evening||night))){
   terrain={counts:levels.map(k=>{
    const group=records.filter(t=>t.level===k&&!t.restricted&&!t.partial);
    const open=group.filter(openTrail);
    const lifts=new Map();
    for(const t of open)for(const [id,status] of support.get(t)||[])lifts.set(id,status);
    return {k,total:group.length,n:open.length,
     lifts:open.every(t=>support.has(t))?lifts:null,
     pending:group.some(t=>!['Open','Closed'].includes(session(t)))};
   })};
  }
 }
 return {terrain,openRuns: [...trails.values()].filter(openTrail),rows,liftFresh,trailFresh,valid,night,excluded,note:parts.join(' · ')};
}

const trailMinimum={stowe:130,tremblant:115,brighton:26,boyne:65,highlands:55,okemo:130,vail:277,breckenridge:226,deervalley:234,whistler:299};
