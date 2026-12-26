// Isolated preview API. Only fixed public reports are fetched. No historical fallback.
const origin='https://dotsthewarlock.github.io';
const urls={
 stowe:'https://spruce-peak-guide.pages.dev/api/stowe',
 brighton:'https://www.mtbrighton.com/the-mountain/mountain-conditions/lift-and-terrain-status.aspx',
 tremblant:'https://vicomap-cdn.resorts-interactive.com/api/maps/1711',
 boyne:'https://www.boynemountain.com/api/reportpal?resortName=bm&useReportPal=true'
};
const name=x=>typeof x==='string'?x.replace(/&#(?:0*39|x27);|&apos;/gi,"'").replace(/&#xe9;|&eacute;/gi,'é').trim().slice(0,120):'';
const status=x=>['Open','Closed','Scheduled','Delayed','On hold'].find(s=>s.toLowerCase()===String(x).trim().toLowerCase().replace(/-/g,' '))||'Unknown';
const time=x=>typeof x==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d(:00)?$/.test(x)?x.slice(0,5):null;
function lift(label,state,start,end,wait,id){
 return {name:name(label),status:status(state),start:time(start),end:time(end),
 wait:Number.isFinite(wait)&&wait>=0&&wait<=360?wait:null,id:Number.isSafeInteger(id)?id:null};
}
const stamp=x=>typeof x==='number'?x:typeof x==='string'&&/(Z|[+-]\d\d:\d\d)$/.test(x)?Date.parse(x):null;
const trail=(label,state,level)=>({name:name(label),status:status(state),level:typeof level==='string'?level:null});
function check(ok){if(!ok)throw Error('invalid report')}
export function parse(resort,raw,checked){
 let lifts,trails,liftTime,trailTime;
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
   trails=d.trails.map(t=>trail(t.name,t.status,null));
  }else if(resort==='boyne'){
   check(d.name==='Boyne Mountain');
   const a=d.facilities.areas.area.find(x=>x.name==='Boyne Mountain');
   liftTime=stamp(d.liftsUpdated);trailTime=stamp(d.trailsUpdated);
   lifts=a.lifts.lift.map(l=>lift(l.name,l.status,l.openTime,l.closeTime,null,l.id));
   trails=a.trails.trail.map(t=>trail(t.name,t.status,({beginner:'Green',intermediate:'Blue',advanced:'Black',expert:'DoubleBlack'})[t.difficultyIcon]||'Other'));
  }
 }
 check(lifts.length>0&&lifts.length<=100&&trails.length<=1000);
 return {resort,checked,liftTime,trailTime,retrievedOnly:resort==='tremblant',lifts:lifts.filter(l=>l.name),trails:trails.filter(t=>t.name)};
}
export default {async fetch(req,env,ctx){
 const url=new URL(req.url),key=url.pathname.slice(1),from=req.headers.get('origin');
 if(req.method!=='GET'||url.search||!Object.hasOwn(urls,key))return new Response(null,{status:404});
 if(from&&from!==origin)return new Response(null,{status:403});
 const cache=caches.default,hit=await cache.match(req.url);
 if(hit)return hit;
 const headers={'Access-Control-Allow-Origin':origin,'X-Content-Type-Options':'nosniff','Cache-Control':'public, max-age=300'};
 try{
  const r=await fetch(urls[key],{redirect:'manual',signal:AbortSignal.timeout(14000),headers:{Accept:key==='brighton'?'text/html':'application/json','User-Agent':'SkiOutlook/1.0 (+https://dotsthewarlock.github.io/quick-deploy/ski-outlook/)'}});
  check(r.ok&&Number(r.headers.get('content-length'))<3000000);
  const raw=await r.text();check(raw.length<3000000);
  const response=Response.json(parse(key,raw,Date.now()),{headers});
  ctx.waitUntil(cache.put(req.url,response.clone()));return response;
 }catch{return Response.json({unavailable:true},{status:503,headers:{...headers,'Cache-Control':'no-store'}})}
}};
