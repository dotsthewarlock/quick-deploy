import {registry} from './connections.mjs?v=174'
import {datedPlan} from './prediction.mjs?v=176';
import {hasHours,plannedOut,scheduleFit} from './decision.mjs?v=175';
import {validate} from './validate.mjs?v=174';
export const levels=['Green','Blue','Black','DoubleBlack'];
const brightonLevels=['Carpet',...levels]
export const filtersFor=id=>id==='brighton'?brightonLevels:levels
export function summaryLevels(selected){
 const grades=levels.filter(k=>selected.has(k)).slice(-2)
 return selected.has('Carpet')?['Carpet',...grades]:grades
}

// A filter is not a new official grade. Keep the provider record immutable.
export function byService(t,l){
 const grade=t.grade??(t.level==='Carpet'?'Green':t.level)
 if(grade!=='Green')return t
 return {...t,grade,level:l.type==='carpet'?'Carpet':'Green'}
}
function classified(data,feed,chosen){
 if(data.resort!=='brighton'||!Array.isArray(feed?.trails))return feed
 const carpet=new Set(),other=new Set()
 for(const l of data.lifts){
  const out=registry.brighton.lifts[l.id]?.out
  if(out?.state!=='verified')continue
  for(const e of out.edges)if(e.state==='verified'&&e.evidence&&e.kind==='direct'){
   const name=Array.isArray(e.trail)?e.trail[1]:e.trail
   ;(l.type==='carpet'?carpet:other).add(name)
  }
 }
 // A shared trail appears once in the trail list. Lift rows retain their own type.
 return {...feed,trails:feed.trails.map(t=>carpet.has(t.name)&&(!other.has(t.name)||
  chosen?.has('Carpet')&&!chosen.has('Green'))?byService(t,{type:'carpet'}):t)}
}
const fresh=(time,now,minutes)=>Number.isFinite(time)&&time<=now+60000&&time>=now-minutes*60000;

// Match the published counters against explicit records before using absence.
// The original lift status remains untouched. No inferred trail or connectivity.
function reconcile(feed,validation,rows,freshReports){
 if(!freshReports||feed?.retrievedOnly)return 'Report stale or unavailable'
 const totals=feed.totals
 if(!totals?.lifts||!totals.trails)return 'Totals unavailable'
 const {links,trails,lifts}=validation
 const matched=new Set([...links.values()].map(x=>x.lift).filter(Boolean))
 if(!lifts.length||!feed.trails.length||matched.size!==lifts.length||
    trails.size!==feed.trails.length||[...trails.values()].some(t=>!t)||
    lifts.some(l=>!Number.isSafeInteger(l.id)||!['Open','Closed','Scheduled','Delayed','On hold','Scenic Only','Unknown'].includes(l.status))||
    feed.trails.some(t=>!Number.isSafeInteger(t.id)||!['Open','Closed','Unknown'].includes(t.status)))return 'Partial records'
 for(const key of ['lifts','trails']){
  const {open,total}=totals[key],items=feed[key]
  if(!Number.isInteger(total)||total<items.length||open!==items.filter(x=>x.status==='Open').length)return 'Totals disagree'
 }
 if(totals.lifts.total!==rows.length||rows.filter(r=>r.status==='Open').length!==totals.lifts.open)return 'Inventory or hours differ'
 for(const r of rows)if(r.status==='Unknown'){
  r.inferred=true
  r.status='Closed'
 }
 // Keep the raw report intact. Normalize only after reconciling both counters.
 for(const [id,t] of trails)if(t.status==='Unknown')trails.set(id,{...t,status:'Closed'})
 return 'Reconciled'
}

// Only explicit open records qualify. No stale, inferred or unmapped connections.
export function model(data,feed,now=Date.now(),chosen){
 const levels=filtersFor(data.resort)
 feed=classified(data,feed,chosen)
 const route=(t,l)=>data.resort==='brighton'?byService(t,l):t
 const validation=validate(data,feed);
 const {links,trails:resolved,lifts:publicLifts}=validation;
 const timeZone=data.tz||'America/Toronto';
 const localDay=n=>new Date(n).toLocaleDateString('en-CA',{timeZone});
 const boyne=['boyne','highlands'].includes(data.resort);
 const valid=feed?.resort===data.resort && fresh(feed.checked,now,10);
 const day=localDay(now);
 const published=t=>valid&&Number.isFinite(t)&&t<=now+60000;
 const current=t=>published(t)&&localDay(t)===day&&(boyne||localDay(feed.checked)===day);
 const liftFresh=!!current(feed?.liftTime),trailFresh=!!current(feed?.trailTime);
 const clock=new Date(now).toLocaleTimeString('en-GB',{timeZone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 const lifts=liftFresh?publicLifts:[];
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
 const windows=data.lifts.filter(l=>l.role!=='transport').map(l=>links.get(l.id).lift)
  .filter(l=>hasHours(l)&&['Scheduled','Open'].includes(l.status));
 const pre=liftFresh&&!feed.retrievedOnly&&windows.length>0&&windows.every(l=>clock<l.start)&&
  (boyne?before&&ops.status!=='Closed':!publicLifts.some(l=>l.status==='Open'&&!hasHours(l)));
 const trails=trailFresh?resolved:new Map();
 const openTrail=t=>!pre&&t&&!t.restricted&&!t.partial&&session(t)==='Open';
 const support=new Map();
 const rows=data.lifts.map(l=>{
  const link=links.get(l.id);
  const live=liftFresh?link.lift:null;
  let status=session(live);
  if(pre&&hasHours(live)&&['Open','Scheduled'].includes(live.status))status='Scheduled';
  if(status==='Open'&&!hasHours(live)&&data.resort==='tremblant')status='Unknown';
  if(status==='Open'&&live.start&&clock<live.start)status='Scheduled';
  if(['Scheduled','Open'].includes(status)&&live.end&&clock>=live.end)status='Closed';
  const wait=status==='Open'&&fresh(feed.liftTime,now,10)&&Number.isFinite(live.wait)?live.wait:null;
  const hours=hasHours(live)?[live.start,live.end]:null;
  const available=t=>!!live&&trailFresh&&openTrail(t)&&levels.includes(t.level);
  if(l.role!=='transport'&&status!=='Scenic Only'&&status!=='Unknown'){
   // A closed lift stays in the denominator. A linked route never contributes to Out.

   for(const {record:t,via} of [...link.out,...link.support]){
    if(!available(t)||(via&&!available(via)))continue;
    if(!support.has(t))support.set(t,new Map());
    support.get(t).set(l.id,status);
   }
  }
  function direction(records){
   const open=[];
   const seen=new Set();
   if(status==='Open')for(const {record,via} of records){
    if(!available(record)||(via&&!available(via))||seen.has(record.name))continue;
    seen.add(record.name);
    open.push(route({name:record.name,level:record.level,grade:record.grade},l));
   }
   return {open,count:level=>open.filter(t=>t.level===level).length||null};
  }
  const planned=status==='Scheduled'&&hours&&clock<live.start&&trailFresh&&!feed.retrievedOnly?plannedOut(link).map(t=>route(t,l)):[];
  return {l,status,wait,hours,planned,incoming:direction(link.in),outgoing:direction(link.out)};
 });
 const brighton=data.resort==='brighton'
 const health=brighton?reconcile(feed,validation,rows,liftFresh&&trailFresh&&fresh(feed.checked,now,10)&&fresh(feed.liftTime,now,120)&&fresh(feed.trailTime,now,120)):null
 // Keep the next-session inference separate from live statuses and trail counts.
 const sessionWindows=health==='Reconciled'?rows.filter(r=>r.hours&&r.l.role!=='transport'&&r.status!=='Scenic Only'):[]
 const beforeHours=sessionWindows.length>0&&sessionWindows.every(r=>clock<r.hours[0])
 const afterHours=sessionWindows.length>0&&sessionWindows.every(r=>clock>=r.hours[1])
 // These edges bound potential terrain only. They never enter live counts.
 const eligible=t=>t&&!t.partial&&!t.restricted&&levels.includes(t.level)
 function potential(l){
  const routes=links.get(l.id).out.filter(({record,via})=>eligible(record)&&(!via||eligible(via)))
   .map(({record:t})=>({name:t.name,level:t.level}))
  // Only verified direct edges omitted from the report. A published record
  // always wins, including restrictions, conflicting identities and parks.
  for(const e of registry.brighton.lifts[l.id]?.out?.edges||[]){
   if(e.kind!=='direct'||e.via||e.state!=='verified'||!e.evidence)continue
   const [id,name]=Array.isArray(e.trail)?e.trail:[null,e.trail]
   if(feed.trails.some(t=>t.name===name||(id!=null&&t.id===id)))continue
   const mapped=Object.values(data.trails||{}).find(t=>t.name===name)
   if(eligible(mapped))routes.push({name,level:mapped.level,physical:true})
  }
  return routes.map(t=>byService(t,l))
 }
 const nextLifts=health==='Reconciled'?rows.filter(r=>r.l.role!=='transport').map(r=>({
  l:r.l,expected:!!r.hours&&r.status!=='Scenic Only',
  routes:plannedOut(links.get(r.l.id)).map(t=>byService(t,r.l)),
  possible:potential(r.l),hours:r.hours,status:r.status
 })):null

 const n=status=>rows.filter(r=>r.status===status).length;
 const parts=[];
 if(pre)parts.push(n('Scheduled')+' scheduled · Before opening');
 else if(ended)parts.push(awaiting?'Closed · Awaiting morning report':'Closed');
 else if(boyne&&valid&&(!liftFresh||!trailFresh))parts.push('Awaiting current report');
 if(night)parts.push('Night skiing');
 if(liftFresh&&!ended&&!pre){
  parts.push(n('Open')+' open');
  if(n('Scheduled'))parts.push(n('Scheduled')+' scheduled');
  if(n('Scenic Only'))parts.push(n('Scenic Only')+' scenic');
  if(n('Unknown'))parts.push(n('Unknown')+(brighton?' unavailable':' unconfirmed'));
 }
 if(brighton&&n('Closed'))parts.push(n('Closed')+' closed')
 if(brighton&&health!=='Reconciled'&&valid)parts.push('Unavailable · '+health)
 if(trailFresh&&!pre&&!ended&&(!evening||night)){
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
 const minimum=brighton?(health==='Reconciled'?feed.totals.trails.total:Infinity):trailMinimum[data.resort]
 const complete=liftFresh&&trailFresh&&!feed.retrievedOnly&&publicLifts.length===rows.length&&
  !n('Unknown')&&trails.size>=minimum&&records.every(Boolean);
 let terrain=pre&&trailFresh?scheduleFit(data,validation,levels,minimum,day):null;
 if(active&&liftFresh&&boyne&&ops.status==='Closed')terrain={closed:true};
 else if(!pre&&active&&complete&&(!evening||night||ski.every(r=>r.status==='Closed')&&publicLifts.every(l=>l.status==='Closed'))){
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
 return {terrain,pre,...(brighton?{health,nextLifts,beforeHours,afterHours,clock,plannedRuns:pre?records.filter(t=>t&&!t.partial&&!t.restricted&&['Open','Scheduled'].includes(t.status)):[]}:{}),openRuns: [...trails.values()].filter(openTrail),rows,liftFresh,trailFresh,valid,night,excluded,note:parts.join(' · ')};
}

const trailMinimum={stowe:130,tremblant:115,brighton:26,boyne:65,highlands:55,okemo:130,vail:277,breckenridge:226,deervalley:234,whistler:299};

// Exact plans only. Estimates are computed separately from live counts.
export function tripTerrain(data,feed,state,date,today,now=Date.now(),chosen){
 if(date===today){
  if(data?.resort==='brighton'&&datedPlan(data,feed,date,now)?.operations?.status==='Closed')
   return {closed:true,scheduled:true,notice:'Confirmed mountain closure'}
  return state?.terrain
 }
 if(date<today||!state?.valid)return null
 const p=datedPlan(data,feed,date,now)
 if(!p||!Array.isArray(p.lifts)||!Array.isArray(p.trails))return null
 if(!p.lifts.every(l=>l&&typeof l.name==='string'&&['Scheduled','Closed','Scenic Only'].includes(l.status))||
    !p.trails.every(t=>t&&typeof t.name==='string'&&['Scheduled','Closed'].includes(t.status)))return null
 const total=p.totals?.trails?.total
 const minimum=data.resort==='brighton'&&Number.isInteger(total)&&total>0?total:trailMinimum[data.resort]
 return scheduleFit(data,validate(data,classified(data,p,chosen)),filtersFor(data.resort),minimum,date)
}
