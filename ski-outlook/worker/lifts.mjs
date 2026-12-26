// Isolated preview API. Only fixed public reports are fetched. No historical fallback.
const origin='https://dotsthewarlock.github.io';
const urls={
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
export function parse(resort,raw,checked){
 let lifts,trails,liftTime,trailTime,operations;
 if(resort==='brighton'){
  const match=[...raw.matchAll(/FR\.TerrainStatusFeed\s*=\s*(\{[^\r\n]+?\});/g)].at(-1);
  const d=JSON.parse(match[1]);
  check(d.ResortId===36 && d.IsSuccessful===true);
  liftTime=trailTime=stamp(d.Date);
  lifts=d.Lifts.map(l=>lift(l.Name,l.Status,l.OpenTime,l.CloseTime,l.WaitTimeInMinutes,l.Id));
  trails=d.GroomingAreas.flatMap(a=>a.Trails.map(t=>trail(t.Name,t.IsOpen===true?'Open':t.IsOpen===false?'Closed':null,t.Difficulty)));
 }else{
  const d=JSON.parse(raw);
  if(resort==='stowe'){
   liftTime=trailTime=stamp(d.time);
   lifts=d.lifts.map(l=>lift(l.name,l.status,l.start,l.end,l.wait,l.id));
   trails=d.trails.map(t=>trail(t.name,t.open===true?'Open':t.open===false?'Closed':null,t.level));
  }else if(resort==='tremblant'){
   check(d.id===1711&&d.client?.id===837&&d.client.active===true);
   liftTime=trailTime=checked;
   lifts=d.lifts.map(l=>lift(l.name,l.status));
   // A map-only result cannot confirm access restrictions. Keep lift status only.
   trails=[];
  }else if(resort==='boyne'){
   check(d.name==='Boyne Mountain');
   const a=d.facilities.areas.area.find(x=>x.name==='Boyne Mountain');
   liftTime=stamp(d.liftsUpdated);trailTime=stamp(d.trailsUpdated);
   const ops=d.operations||{};
   operations={status:status(ops.resortStatus),start:time(ops.openTime),end:time(ops.closeTime),nightStart:time(ops.nightOpenTime),nightEnd:time(ops.nightCloseTime)};
   lifts=a.lifts.lift.map(l=>({...lift(l.name,l.status,l.openTime,l.closeTime,null,l.id),night:status(l.nightStatus)}));
   trails=a.trails.trail.map(t=>({...trail(t.name,t.status,({beginner:'Green',intermediate:'Blue',advanced:'Black',expert:'DoubleBlack'})[t.difficultyIcon]||'Other'),night:status(t.nightStatus)}));
  }
 }
 check(lifts.length>0&&lifts.length<=100&&trails.length<=1000);
 return {resort,checked,operations,liftTime,trailTime:resort==='tremblant'?null:trailTime,retrievedOnly:resort==='tremblant',lifts:lifts.filter(l=>l.name),trails:trails.filter(t=>t.name)};
}
// Same public report, resort and language as the TELUS English widget.
// Keep widget configuration server-side. Never return upstream URLs or errors.
async function telus(signal){
 const cfg=await fetch('https://v4.mtnfeed.com/resorts/tremblant-en.json',{signal,redirect:'manual',cf:{cacheEverything:true,cacheTtl:3600}});
 check(cfg.ok);
 const settings=await cfg.json();
 check(settings.resortIds?.length===1&&settings.resortIds[0]===4&&settings.bearerToken);
 const u=new URL('https://mtnpowder.com/feed/v3.json');
 u.searchParams.set('bearer_token',settings.bearerToken);
 u.searchParams.set('resortId[]','4');
 const r=await fetch(u,{redirect:'manual',signal,headers:{Accept:'application/json'}});
 check(r.ok);
 const d=await r.json();
 check(d.Resorts?.length===1&&/tremblant/i.test(d.Resorts[0].Name));
 return d.Resorts[0];
}
function localClock(s){
 const m=/^(1[0-2]|[1-9]):([0-5]\d) (AM|PM)$/.exec(s);
 return m?String(+m[1]%12+(m[3]==='PM'?12:0)).padStart(2,'0')+':'+m[2]:null;
}
export function mountain(d,checked){
 const date=stamp(d.LastUpdate);
 check(Number.isFinite(date));
 const weekday=new Intl.DateTimeFormat('en-US',{weekday:'long',timeZone:'America/Toronto'}).format(checked);
 const areas=d.MountainAreas.filter(a=>['South Side','North Side','The Edge','Versant Soleil','Pedestrian Village'].includes(a.Name));
 const lifts=areas.flatMap(a=>a.Lifts||[]).map(l=>{
  const h=l.Hours?.[weekday];
  return lift(l.Name,l.StatusEnglish,localClock(h?.Open),localClock(h?.Close),null,l.Id);
 });
 const trails=areas.flatMap(a=>a.Trails||[]).map(t=>{
  const level=({Easy:'Green',Difficult:'Blue','Very Difficult':'Black','Extreme Terrain':'DoubleBlack','Terrain Park':'TerrainPark'})[t.Difficulty]||'Other';
  const restricted=t.StatusEnglish==='open_ski_school_only';
  const partial=['upper_open','lower_open'].includes(t.StatusEnglish);
  return {...trail(t.Name,t.StatusEnglish,level),restricted,partial};
 });
 check(lifts.length&&trails.length);
 return {resort:'tremblant',source:'TELUS',checked,liftTime:date,trailTime:date,lifts,trails};
}

export default {async fetch(req,env,ctx){
 const url=new URL(req.url),key=url.pathname.slice(1),from=req.headers.get('origin');
 if(req.method!=='GET'||url.search||!Object.hasOwn(urls,key))return new Response(null,{status:404});
 if(from&&from!==origin)return new Response(null,{status:403});
 const cache=caches.default,hit=await cache.match(req.url+"?schema=4");
 if(hit)return hit;
 const headers={'Access-Control-Allow-Origin':origin,'X-Content-Type-Options':'nosniff','Cache-Control':'public, max-age=300'};
 try{
  if(key==='tremblant'){
   try{
    const d=await telus(AbortSignal.timeout(8000));
    const result=mountain(d,Date.now());
    const response=Response.json(result,{headers});
    ctx.waitUntil(cache.put(req.url+"?schema=4",response.clone()));
    return response;
   }catch{/* The map remains a partial fallback. */}
  }
  const r=await fetch(urls[key],{redirect:'manual',signal:AbortSignal.timeout(14000),headers:{Accept:key==='brighton'?'text/html':'application/json','User-Agent':'SkiOutlook/1.0 (+https://dotsthewarlock.github.io/quick-deploy/ski-outlook/)'}});
  check(r.ok&&Number(r.headers.get('content-length'))<3000000);
  const raw=await r.text();check(raw.length<3000000);
  const response=Response.json(parse(key,raw,Date.now()),{headers});
  ctx.waitUntil(cache.put(req.url+"?schema=4",response.clone()));return response;
 }catch{return Response.json({unavailable:true},{status:503,headers:{...headers,'Cache-Control':'no-store'}})}
}};
