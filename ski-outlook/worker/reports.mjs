const origin='https://dotsthewarlock.github.io';
const resorts={
 stowe:[18,'https://www.stowe.com/the-mountain/mountain-conditions/','terrain-and-lift-status'],
 brighton:[36,'https://www.mtbrighton.com/the-mountain/mountain-conditions/','lift-and-terrain-status'],
 tremblant:[null,'https://vicomap-cdn.resorts-interactive.com/api/maps/1711']
};
function check(v){if(!v)throw Error('invalid')}
function numeric(s){const n=Number(s);return s!=null&&s!==''&&Number.isFinite(n)&&n>=0&&n<=5000?n:null}
function snowDate(t){
 const m=/^Updated (.+) at (\d+):(\d+) (AM|PM) (EST|EDT)$/.exec(t);check(m);
 return Date.parse(m[1]+' '+m[2]+':'+m[3]+' '+m[4]+' GMT'+(m[5]==='EST'?'-0500':'-0400'))
}
function vail(raw,id,kind){
 const key=kind==='ops'?'TerrainStatusFeed':'snowReportData';
 const lines=[...raw.matchAll(new RegExp('FR\\.'+key+'\\s*=\\s*(\\{[^\\r\\n]+?\\});\\s*(?:\\r?\\n|$)','g'))];
 check(lines.length&&lines.length<=2);
 const data=JSON.parse(lines.at(-1)[1]);
 if(kind==='snow'){
  const v={};
  for(const [a,b] of Object.entries({base:'BaseDepth',snow24:'TwentyFourHourSnowfall',snow48:'FortyEightHourSnowfall',snow7:'SevenDaySnowfall',season:'CurrentSeason'})){
   const n=numeric(data[b]?.Centimeters);if(n!==null)v[a]=n
  }
  check(Object.keys(v).length);
  return {time:snowDate(data.LastUpdatedText),values:v,surface:typeof data.OverallSnowConditions==='string'?data.OverallSnowConditions.slice(0,65):''}
 }
 check(data.ResortId===resorts[id][0]&&data.IsSuccessful===true&&data.Lifts.length);
 const runs=data.GroomingAreas.flatMap(a=>a.Trails);
 check(runs.length&&runs.every(t=>typeof t.IsOpen==='boolean')&&data.Lifts.every(l=>typeof l.Status==='string'));
 const open=runs.filter(t=>t.IsOpen),lifts=data.Lifts.filter(l=>l.Status==='Open');
 const values={lifts:lifts.length,trails:open.length,green:open.filter(t=>t.Difficulty==='Green').length,blue:open.filter(t=>t.Difficulty==='Blue').length};
 if(open.every(t=>typeof t.IsGroomed==='boolean'))values.groomed=open.filter(t=>t.IsGroomed).length;
 const focus=data.Lifts.filter(l=>id==='stowe'?/^(Meadows Quad|Meadows Carpet|Adventure Triple)$/.test(l.Name):/carpet|rope tow/i.test(l.Name));
 return {time:Date.parse(data.Date),values,focus:focus.map(l=>[l.Name,l.Status]).slice(0,8)}
}
function fromGuide(d){
 check(d.lifts?.length&&d.trails?.length&&d.trails.every(t=>typeof t.open==='boolean')&&d.lifts.every(l=>typeof l.status==='string'));
 const open=d.trails.filter(t=>t.open);
 return {time:d.time,values:{lifts:d.lifts.filter(l=>l.status==='Open').length,trails:open.length,green:open.filter(t=>t.level==='Green').length,blue:open.filter(t=>t.level==='Blue').length,groomed:open.filter(t=>t.groomed).length},focus:d.lifts.filter(l=>/^(Meadows Quad|Meadows Carpet|Adventure Triple)$/.test(l.name)).map(l=>[l.name,l.status])}
}
function tremblant(raw,checked){
 const d=JSON.parse(raw);
 check(d.id===1711&&d.client?.id===837&&d.client.active===true);
 const openCount=items=>{
  check(Array.isArray(items)&&items.length&&items.length<=1000);
  const statuses=items.map(item=>typeof item?.status==='string'?item.status.trim().toLowerCase():'');
  check(statuses.some(s=>s==='open'||s==='closed'));
  return statuses.filter(s=>s==='open').length
 };
 const values={trails:openCount(d.trails),lifts:openCount(d.lifts)};
 // Map features can omit status. Never infer closed counts or terrain percentages.
 for(const [field,key] of [['groomed','groomed'],['snowmaking','making']]){
  if(d.trails.some(t=>typeof t?.[field]==='boolean'))values[key]=d.trails.filter(t=>t?.[field]===true).length
 }
 return {time:checked,retrievalTime:true,values}
}
export default {async fetch(req,env,ctx){
 const url=new URL(req.url),route=/^\/(stowe|brighton|tremblant)\/(ops|snow)$/.exec(url.pathname);
 if(req.method!=='GET'||!route||url.search||(route[1]==='tremblant'&&route[2]!=='ops'))return new Response(null,{status:404});
 const src=req.headers.get('Origin');if(src&&src!==origin)return new Response(null,{status:403});
 const [,id,kind]=route,cfg=resorts[id],key=new Request(url.href),cache=caches.default;
 const hit=await cache.match(key);if(hit)return hit;
 const headers={'Access-Control-Allow-Origin':origin,'X-Content-Type-Options':'nosniff','Cache-Control':'public, max-age='+(kind==='ops'?900:1800)};
 let reason='fetch';try{
  const guide=id==='stowe'&&kind==='ops';
  const target=guide?'https://spruce-peak-guide.pages.dev/api/stowe':cfg[1]+(id==='tremblant'?'':(kind==='ops'?cfg[2]:'snow-and-weather-report')+'.aspx');
  const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),14500);const res=await fetch(target,{redirect:'manual',headers:{'User-Agent':'SkiOutlook/1.0 (+https://dotsthewarlock.github.io/quick-deploy/ski-outlook/)','Accept':guide||id==='tremblant'?'application/json':'text/html'},signal:controller.signal});clearTimeout(timer);
  reason='HTTP '+res.status;check(res.ok&&Number(res.headers.get('content-length'))<3000000);
  const raw=await res.text(),checked=Date.now();check(raw.length<3000000);
  reason=raw.includes('FR.TerrainStatusFeed')||raw.includes('FR.snowReportData')?'format':'no report';const report=guide?fromGuide(JSON.parse(raw)):id==='tremblant'?tremblant(raw,checked):vail(raw,id,kind);
  reason='date';check(Number.isFinite(report.time)&&report.time<=checked+300000);
  reason='cache';const response=Response.json({id,kind,checked,...report},{headers});
  ctx.waitUntil(cache.put(key,response.clone()));return response
 }catch(e){return Response.json({id,kind,unavailable:true,reason,error:e.name},{status:503,headers:{...headers,'Cache-Control':'no-store'}})}
}}