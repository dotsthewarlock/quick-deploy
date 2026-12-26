export const levels=['Green','Blue','Black','DoubleBlack'];
export const summaryLevels=selected=>levels.filter(k=>selected.has(k)).slice(-2);
const key=s=>s.normalize('NFC').trim().replace(/[’‘]/g,"'").replace(/\s+/g,' ').toLowerCase();
const fresh=(time,now,minutes)=>Number.isFinite(time)&&time<=now+60000&&time>=now-minutes*60000;
const localDay=n=>new Date(n).toLocaleDateString('en-CA',{timeZone:'America/Toronto'});
function index(rows,fields){
 const map=new Map();
 for(const row of rows){
  const k=key(row.name),prev=map.get(k);
  if(!map.has(k))map.set(k,row);
  else if(!prev||fields.some(f=>prev[f]!==row[f]))map.set(k,null);
 }
 return map;
}
// Only explicit open records qualify. No stale, inferred or unmapped connections.
export function model(data,feed,now=Date.now()){
 const valid=feed?.resort===data.resort && fresh(feed.checked,now,10);
 const current=t=>valid&&fresh(t,now,120)&&localDay(t)===localDay(now);
 const liftFresh=!!current(feed?.liftTime),trailFresh=!!current(feed?.trailTime);
 const lifts=index(liftFresh?feed.lifts:[],['id','status','start','end','wait']);
 const trails=index(trailFresh?feed.trails:[],['status','level']);
 const rows=data.lifts.map(l=>{
  const keys=[l.name,...l.aliases].map(key).filter(k=>lifts.has(k));
  const candidate=keys.length===1?lifts.get(keys[0]):null;
  const live=candidate&&(!l.sourceId||candidate.id===l.sourceId)?candidate:null;
  const status=live?.status||'Unknown';
  const wait=status==='Open'&&fresh(feed.liftTime,now,10)&&Number.isFinite(live.wait)?live.wait:null;
  const hours=live?.start&&live.end&&live.start<live.end?[live.start,live.end]:null;
  function direction(edges){
   const open=[],known=new Set(),unknown=new Set();
   for(const e of edges){
    if(e.confidence!=='verified')continue;
    const t=data.trails[e.trail],record=trails.get(key(t.name));
    const level=record?.level??(data.resort==='tremblant'?t.level:null);
    if(!record||!levels.includes(level)||!['Open','Closed'].includes(record.status)){
     if(t.level)unknown.add(t.level);
     continue;
    }
    known.add(level);
    if(record.status==='Open')open.push({name:record.name,level});
   }
   function count(level){
    const n=open.filter(t=>t.level===level).length;
    return n||((known.has(level)&&!unknown.has(level))?0:null);
   }
   return {open,count};
  }
  return {l,status,wait,hours,incoming:direction(l.incoming),outgoing:direction(l.outgoing)};
 });
 return {rows,liftFresh,trailFresh,valid};
}
