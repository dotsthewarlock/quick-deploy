// Isolated preview API. Only fixed public reports are fetched. No historical fallback.
const origin='https://dotsthewarlock.github.io';
const vail={brighton:36,okemo:13,vail:15,breckenridge:4,whistler:19}
const reportPal={boyne:'Boyne Mountain',highlands:'Boyne Highlands'}
const widgets={tremblant:['tremblant-en',4,'America/Toronto'],deervalley:['deer-valley',49,'America/Denver']}
const urls={
 highlands:'https://www.highlandsharborsprings.com/api/reportpal?resortName=th&useReportPal=true',
 okemo:'https://www.okemo.com/the-mountain/mountain-conditions/lift-and-terrain-status.aspx',
 vail:'https://www.vail.com/the-mountain/mountain-conditions/terrain-and-lift-status',
 breckenridge:'https://www.breckenridge.com/the-mountain/mountain-conditions/terrain-and-lift-status.aspx',
 whistler:'https://www.whistlerblackcomb.com/the-mountain/mountain-conditions/terrain-and-lift-status.aspx',
 deervalley:null,
 stowe:'https://spruce-peak-guide.pages.dev/api/stowe',
 brighton:'https://www.mtbrighton.com/the-mountain/mountain-conditions/lift-and-terrain-status.aspx',
 tremblant:'https://vicomap-cdn.resorts-interactive.com/api/maps/1711',
 boyne:'https://www.boynemountain.com/api/reportpal?resortName=bm&useReportPal=true'
};
const name=x=>typeof x==='string'?x.replace(/&#(?:0*39|x27);|&apos;/gi,"'").replace(/&#xe9;|&eacute;/gi,'é').trim().slice(0,120):'';
const status=x=>['Open','Closed','Scheduled','Delayed','On hold','Scenic Only'].find(s=>s.toLowerCase()===String(x).trim().toLowerCase().replace(/-/g,' '))||'Unknown';
const time=x=>typeof x==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d(:00)?$/.test(x)?x.slice(0,5):null;
function lift(label,state,start,end,wait,id){
 return {name:name(label),status:status(state),start:time(start),end:time(end),
 wait:Number.isFinite(wait)&&wait>=0&&wait<=360?wait:null,id:Number.isSafeInteger(id)?id:null};
}
const stamp=x=>typeof x==='number'?x:typeof x==='string'&&/(Z|[+-]\d\d:?\d\d)$/.test(x)?Date.parse(x.replace(/([+-]\d\d)(\d\d)$/,'$1:$2')):null;
const trail=(label,state,level)=>({name:name(label),status:status(state),level:typeof level==='string'?level:null});
function check(ok){if(!ok)throw Error('invalid report')}
// Brighton publishes open/total pairs in the operational page, outside FR.
// Ignore script text, marketing inventory and ambiguous copies of the counters.
function operationalTotals(raw){
 const visible=raw.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,' ')
  .replace(/<!--[\s\S]*?-->|<[^>]*>|&nbsp;|&#160;/gi,' ')
 const pairs={}
 for(const [,a,b,k] of visible.matchAll(/\b(\d{1,3})\s*\/\s*(\d{1,3})\s*(Lifts|Trails)\s+Open\b/gi)){
  const key=k.toLowerCase(),old=pairs[key]
  if(+b<1||+a>+b||old&&(old.open!==+a||old.total!==+b))return null
  pairs[key]={open:+a,total:+b}
 }
 return pairs.lifts&&pairs.trails?pairs:null
}
export function parse(resort,raw,checked){
 let lifts,trails,liftTime,trailTime,operations;
 const context={};
 function countFlags(rows,field,key){
  if(rows.length&&rows.every(t=>typeof t?.[field]==='boolean'))context[key]=rows.filter(t=>t[field]).length;
 }
 if(Object.hasOwn(vail,resort)){
  const match=resort==='brighton'?[...raw.matchAll(/FR\.TerrainStatusFeed\s*=\s*(\{[\s\S]*?\})\s*;/g)].at(-1):[...raw.matchAll(/FR\.TerrainStatusFeed\s*=\s*(\{[^\r\n]+?\});/g)].at(-1);
  const d=JSON.parse(match[1]);
  check(d.ResortId===vail[resort] && d.IsSuccessful===true);
  liftTime=trailTime=stamp(d.Date);
  countFlags(d.GroomingAreas.flatMap(a=>a.Trails),'IsGroomed','groomed');
  lifts=d.Lifts.map(l=>lift(l.Name,l.Status,l.OpenTime,l.CloseTime,l.WaitTimeInMinutes,l.Id));
  trails=d.GroomingAreas.flatMap(a=>a.Trails.map(t=>({...trail(t.Name,t.IsOpen===true?'Open':t.IsOpen===false?'Closed':null,t.Difficulty),
   ...(resort==='brighton'?{groomed:t.IsGroomed===true,making:t.IsSnowMaking===true||t.IsSnowmaking===true}:{}),
   id:t.Id,area:name(a.Name),restricted:/staff only|ski school only|race only|private event/i.test(t.TrailInfo||''),partial:/partial|upper only|lower only/i.test(t.TrailInfo||'')} )));
 }else{
  const d=JSON.parse(raw);
  if(resort==='stowe'){
   liftTime=trailTime=stamp(d.time);
   countFlags(d.trails,'groomed','groomed');
   lifts=d.lifts.map(l=>lift(l.name,l.status,l.start,l.end,l.wait,l.id));
   trails=d.trails.map(t=>trail(t.name,t.open===true?'Open':t.open===false?'Closed':null,t.level));
  }else if(resort==='tremblant'){
   check(d.id===1711&&d.client?.id===837&&d.client.active===true);
   liftTime=trailTime=checked;
   lifts=d.lifts.map(l=>lift(l.name,l.status));
   if(Array.isArray(d.trails)){
    countFlags(d.trails,'snowmaking','snowmaking');
    countFlags(d.trails,'groomed','groomed');
   }
   // A map-only result cannot confirm access restrictions. Keep lift status only.
   trails=[];
  }else if(Object.hasOwn(reportPal,resort)){
   check(d.name===reportPal[resort]);
   const a=d.facilities.areas.area.find(x=>x.name===reportPal[resort]);
   liftTime=stamp(d.liftsUpdated);trailTime=stamp(d.trailsUpdated);
   const totals=d.currentConditions?.resortwide;
   const n=totals?.numTrailsGroomed;
   if(Number.isInteger(n)&&n>=0&&Number.isInteger(totals.numTrailsTotal)&&n<=totals.numTrailsTotal)context.groomed=n;
   const ops=d.operations||{};
   operations={status:status(ops.resortStatus),start:time(ops.openTime),end:time(ops.closeTime),nightStart:time(ops.nightOpenTime),nightEnd:time(ops.nightCloseTime)};
   lifts=a.lifts.lift.map(l=>({...lift(l.name,l.status,l.openTime,l.closeTime,null,l.id),night:status(l.nightStatus)}));
   trails=a.trails.trail.map(t=>({...trail(t.name,t.status,({beginner:'Green',intermediate:'Blue',advanced:'Black',expert:'DoubleBlack'})[t.difficultyIcon]||'Other'),night:status(t.nightStatus)}));
  }
 }
 check(lifts.length>0&&lifts.length<=100&&trails.length<=1000);
 const totals=resort==='brighton'&&lifts.every(l=>l.name)&&trails.every(t=>t.name)?operationalTotals(raw):null;
 return {resort,checked,operations,...(totals?{totals}:{}),...(Object.keys(context).length?{context}:{}),liftTime,trailTime:resort==='tremblant'?null:trailTime,retrievedOnly:resort==='tremblant',lifts:lifts.filter(l=>l.name),trails:trails.filter(t=>t.name)};
}
// Same public report, resort and language as the TELUS English widget.
// Keep widget configuration server-side. Never return upstream URLs or errors.
async function telus(signal,key){
 const [path,id]=widgets[key];
 const cfg=await fetch('https://v4.mtnfeed.com/resorts/'+path+'.json',{signal,redirect:'manual',cf:{cacheEverything:true,cacheTtl:3600}});
 check(cfg.ok);
 const settings=await cfg.json();
 check(settings.resortIds?.length===1&&settings.resortIds[0]===id&&settings.bearerToken);
 const u=new URL('https://mtnpowder.com/feed/v3.json');
 u.searchParams.set('bearer_token',settings.bearerToken);
 u.searchParams.set('resortId[]',String(id));
 const r=await fetch(u,{redirect:'manual',signal,headers:{Accept:'application/json'}});
 check(r.ok);
 const d=await r.json();
 check(d.Resorts?.length===1&&(key==='deervalley'?/^Deer Valley/i:/tremblant/i).test(d.Resorts[0].Name));
 return d.Resorts[0];
}
function localClock(s){
 const m=/^(1[0-2]|[1-9]):([0-5]\d) (AM|PM)$/.exec(s);
 return m?String(+m[1]%12+(m[3]==='PM'?12:0)).padStart(2,'0')+':'+m[2]:null;
}
export function mountain(d,checked,resort='tremblant'){
 const date=stamp(d.LastUpdate);
 check(Number.isFinite(date));
 const weekday=new Intl.DateTimeFormat('en-US',{weekday:'long',timeZone:widgets[resort][2]}).format(checked);
 const areas=d.MountainAreas.filter(a=>resort==='deervalley'||['South Side','North Side','The Edge','Versant Soleil','Pedestrian Village'].includes(a.Name));
 const lifts=areas.flatMap(a=>a.Lifts||[]).map(l=>{
  const h=l.Hours?.[weekday];
  return lift(l.Name,l.StatusEnglish,localClock(h?.Open),localClock(h?.Close),null,l.Id);
 });
 const trails=areas.flatMap(a=>a.Trails||[]).map(t=>{
  const level=({Intermediate:'Blue','Advanced Intermediate':'Blue',Expert:'Black','Extremely Difficult':'DoubleBlack',Easy:'Green',Difficult:'Blue','Very Difficult':'Black','Extreme Terrain':'DoubleBlack','Terrain Park':'TerrainPark'})[t.Difficulty]||'Other';
  const restricted=t.StatusEnglish==='open_ski_school_only';
  const partial=['upper_open','lower_open'].includes(t.StatusEnglish);
  const state=t.StatusEnglish==='groomers_choice'&&t.StatusIcon==='open'?'Open':t.StatusEnglish;
  return {...trail(t.Name,state,level),id:t.Id,area:name(t.MountainAreaName),restricted,partial,advancedBlue:t.Difficulty==='Advanced Intermediate'};
 });
 check(lifts.length&&trails.length);
 return {resort,source:'TELUS',checked,liftTime:date,trailTime:date,lifts,trails};
}

export default {async fetch(req,env,ctx){
 const url=new URL(req.url),key=url.pathname.slice(1),from=req.headers.get('origin');
 if(req.method!=='GET'||url.search||!Object.hasOwn(urls,key))return new Response(null,{status:404});
 if(from&&from!==origin)return new Response(null,{status:403});
 const cache=caches.default,hit=await cache.match(req.url+"?schema=5");
 if(hit)return hit;
 const headers={'Access-Control-Allow-Origin':origin,'X-Content-Type-Options':'nosniff','Cache-Control':'public, max-age=300'};
 try{
  if(Object.hasOwn(widgets,key)){
   try{
    const d=await telus(AbortSignal.timeout(14000),key);
    const result=mountain(d,Date.now(),key);
    const response=Response.json(result,{headers});
    ctx.waitUntil(cache.put(req.url+"?schema=5",response.clone()));
    return response;
   }catch(e){if(!urls[key])throw e}
  }
  const r=await fetch(urls[key],{redirect:'manual',signal:AbortSignal.timeout(14000),headers:{Accept:Object.hasOwn(vail,key)?'text/html':'application/json','User-Agent':'SkiOutlook/1.0 (+https://dotsthewarlock.github.io/quick-deploy/ski-outlook/)'}});
  check(r.ok&&Number(r.headers.get('content-length'))<3000000);
  const raw=await r.text();check(raw.length<3000000);
  const response=Response.json(parse(key,raw,Date.now()),{headers});
  ctx.waitUntil(cache.put(req.url+"?schema=5",response.clone()));return response;
 }catch{return Response.json({unavailable:true},{status:503,headers:{...headers,'Cache-Control':'no-store'}})}
}};
