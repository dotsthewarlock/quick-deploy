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
// Only explicit open records qualify. No stale, inferred or unmapped connections.
export function model(data,feed,now=Date.now()){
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
 const ended=boyne&&(before||(schedule&&(liftFresh||trailFresh)&&clock>=close)||((liftFresh||trailFresh)&&ops?.status==='Closed'));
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
    if(openTrail(record))open.push({name:record.name,level});
   }
   function count(level){
    const n=open.filter(t=>t.level===level).length;
    return n||((known.has(level)&&!unknown.has(level))?0:null);
   }
   return {open,count};
  }
  return {l,status,wait,hours,incoming:direction(l.incoming),outgoing:direction(l.outgoing)};
 });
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
 return {openRuns: [...trails.values()].filter(openTrail),rows,liftFresh,trailFresh,valid,night,excluded,note:parts.join(' · ')};
}
