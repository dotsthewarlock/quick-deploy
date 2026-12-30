import {snowReport,history as weatherHistory,operations,current as freshAt} from './evidence.mjs?v=190'
import {assess} from './skiability.mjs?v=192'
import {remember} from './session.mjs?v=192'
const pilot={id:'brighton',reports:'https://ski-outlook-reports.dotsthewarlock.workers.dev/',historyDays:7}
import {project,conditions,datedPlan} from './prediction.mjs?v=176'
import {inventory,seats as seatCount,published} from './inventory.mjs?v=174'
import {priority} from './decision.mjs?v=175'
import {model,levels,filtersFor,summaryLevels,tripTerrain} from './live.mjs?v=191';
const api='https://ski-outlook-lifts-preview.dotsthewarlock.workers.dev/';
const $=id=>document.getElementById(id),url=new URL(location.href);
const labelFor=k=>k==='DoubleBlack'?'Double':k,types={chair:'Chairlift',express:'Express',gondola:'Gondola',tow:'Rope tow',carpet:'Carpet'};
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const icon=t=>'<svg aria-hidden="true"><use href="#ski-'+t+'"/></svg>';
const dot=t=>t==='Carpet'?icon('carpet'):'<i class="'+t+'" role="img" aria-label="'+t+'"></i>';
import {RES,validDate,localDay,daynum,update,outlook,sessionWeather} from './engine.mjs?v=192'
const params=url.searchParams, sheet=document.querySelector('dialog'),nav=document.querySelector('nav')
const get=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}}
function put(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}}
const prefs=get('ski16.pref',{}),savedKey='ski16.trips'
const exists=k=>Object.hasOwn(RES,k)
const name=k=>k==='stowe'?'Stowe':RES[k].name
let id=[params.get('resort'),prefs.id,'stowe'].find(exists)
const today=()=>localDay(Date.now(),RES[id].tz)
const add=(d,n)=>new Date((daynum(d)+n)*86400000).toISOString().slice(0,10)
const fmt=d=>new Date(d+'T12:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})
const clean=a=>[...new Set(a.filter(validDate))].sort().slice(0,61)
const span=(a,b)=>validDate(a)&&validDate(b)&&b>=a&&daynum(b)-daynum(a)<=60?Array.from({length:daynum(b)-daynum(a)+1},(_,i)=>add(a,i)):[]
const period=a=>fmt(a[0])+(a.length>1?' – '+fmt(a.at(-1)):'')
const tabs=['lifts','trails','weather']
const defaultTab=()=>day!==today()||dates.length>1?'weather':'lifts'
function readLevels(raw,resort=id){
 const selected=filtersFor(resort).filter(t=>String(raw).toLowerCase().replaceAll('-','').split(',').includes(t.toLowerCase()))
 return new Set(selected.length?selected:String(raw).toLowerCase().includes('carpet')?['Green','Blue']:levels)
}
let chosen=readLevels(params.get('levels')??prefs.levels??'green,blue')
let dates=clean((params.get('dates')||'').split(','))
const start=params.get('date')||params.get('start')
if(!dates.length)dates=span(start,params.get('end')||start)
let rolling=!dates.length
if(rolling)dates=[today()]
let day=dates.includes(params.get('day'))?params.get('day'):dates[0]
let tab=tabs.includes(params.get('tab'))?params.get('tab'):defaultTab()
let recent=Array.isArray(prefs.recent)?prefs.recent.filter(exists):[]
let lesson=null
const lessonPattern=/^([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d$/
function lessonFrom(v){return lessonPattern.test(v)&&v.slice(0,5)<v.slice(6)?{start:v.slice(0,5),end:v.slice(6)}:null}
lesson=lessonFrom(params.get('lesson'))
const code=()=>[...chosen].join(',').toLowerCase()
function sync(){
 recent=[id,...recent.filter(x=>x!==id)].slice(0,4)
 put('ski16.pref',{id,recent,levels:code()})
 const q=new URLSearchParams({resort:id,levels:code(),tab})
 if(!rolling){
  if(dates.length===1)q.set('date',day)
  else{
   if(span(dates[0],dates.at(-1)).length===dates.length){q.set('start',dates[0]);q.set('end',dates.at(-1))}
   else q.set('dates',dates.join(','))
   q.set('day',day)
  }
 }
 if(lesson)q.set('lesson',lesson.start+'-'+lesson.end)
 history.replaceState(null,'','?'+q)
}
const show=(title,html)=>{
 $('heading').textContent=title;$('sheet').innerHTML=html
 if(!sheet.open)sheet.showModal()
 sheet.scrollTop=0
}
$('close').onclick=()=>sheet.close()
sheet.onclick=e=>{if(e.target===sheet&&e.clientY<sheet.getBoundingClientRect().top)sheet.close()}
$('resort').onclick=()=>{
 show('Choose resort','<input type="search" id="search" placeholder="Find a resort" aria-label="Search resorts"><div id="options"></div>')
 function filter(){
  const term=$('search').value.trim().toLowerCase()
  const ids=[...new Set([...recent,...Object.keys(RES).sort((a,b)=>name(a).localeCompare(name(b)))])].filter(k=>(name(k)+' '+k+(k==='highlands'?' boyne highlands':'')).toLowerCase().includes(term))
  $('options').innerHTML=ids.map(k=>'<button class="pick" data-key="'+k+'">'+(k===id?'✓ ':'')+name(k)+'<small>'+(k===id?'Selected':'')+'</small></button>').join('')||'<p>No resorts found</p>'
  for(const b of $('options').children)if(b.dataset.key)b.onclick=()=>{
   id=b.dataset.key
   chosen=readLevels(code())
   if(rolling)day=(dates=[today()])[0]

   sheet.close();activate()
  }
 }
 $('search').oninput=filter;filter()
}
function chooseDays(a,auto=false){
 dates=a;rolling=auto;day=a.find(d=>d>=today())||a[0];tab=defaultTab();sheet.close();activate()
}
function dateForm(trip){
 const a=trip?.dates||dates
 return '<div class="actions"><label>Start<input type="date" required id="from" value="'+a[0]+'"></label><label>End (optional)<input type="date" id="to" value="'+(a.length>1?a.at(-1):'')+'"></label></div><p role="alert" id="error"></p>'
}
function formDates(orig){
 const a=$('from').value,b=$('to').value||a
 const result=orig&&a===orig[0]&&b===orig.at(-1)?orig:span(a,b)
 if(!result.length)$('error').textContent='Choose a start and an end within 60 days.'
 return result
}
$('date').onclick=()=>{
 show('Choose dates','<div class="actions"><button id="today">Today</button><button id="tomorrow">Tomorrow</button></div>'+dateForm()+'<div class="actions"><button id="saveAs">Save trip</button><button id="apply" class="primary">Apply</button></div>')
 $('today').onclick=()=>chooseDays([today()],true)
 $('tomorrow').onclick=()=>chooseDays([add(today(),1)])
 $('from').onchange=()=>{if($('to').value<$('from').value)$('to').value=''}
 $('apply').onclick=()=>{const a=formDates(dates);if(a.length)chooseDays(a)}
 $('saveAs').onclick=()=>{const a=formDates(dates);if(a.length)edit(null,a)}
}
function records(){
 const raw=get(savedKey,[])
 return Array.isArray(raw)?raw.filter(t=>t&&exists(t.id)&&Array.isArray(t.dates)&&t.dates.length&&t.dates.every(validDate)):[]
}
function planner(){
 const groups=get('ski-outlook.plan.v1',{})?.plan?.groups
 if(!Array.isArray(groups))return []
 return groups.filter(g=>exists(g?.resort_id)).map(g=>({
  id:g.resort_id,label:g.label,dates:g.ski_dates?.length?clean(g.ski_dates):span(g.window_start,g.window_end_inclusive),
  lesson:lessonFrom(g.lesson_local_time?.start+'-'+g.lesson_local_time?.end),external:true
 })).filter(t=>t.dates.length)
}
function edit(t,a=dates){
 const k=t?.id||id
 show(t?'Edit trip':'Save trip','<label>Name<input maxlength="80" id="label" value="'+esc(t?.label||name(k))+'"></label><label>Resort<select id="place" style="display:block;max-width:100%;width:100%;font-size:16px">'+Object.keys(RES).map(x=>'<option value="'+x+'" '+(x===k?'selected':'')+'>'+name(x)+'</option>').join('')+'</select></label>'+dateForm({dates:a})+'<div class="actions">'+(t?'<button id="remove">Delete</button>':'')+'<button class="primary" id="save">Save trip</button></div>')
 const rest=()=>records().filter(x=>x.key!==t?.key)
 if(t)$('remove').onclick=()=>{if(confirm('Delete this saved trip?')&&put(savedKey,rest()))trips()}
 $('save').onclick=()=>{
  const d=formDates(a);if(!d.length)return
  const x={key:t?.key||crypto.randomUUID(),label:$('label').value.trim()||name($('place').value),id:$('place').value,dates:d,levels:[...readLevels(t?.levels||code(),$('place').value)].join(',').toLowerCase(),lesson:t?t.lesson:lesson}
  if(!put(savedKey,[x,...rest()])){$('error').textContent='Device storage unavailable';return}
  openTrip(x)
 }
}
function openTrip(t){
 id=t.id;lesson=t.lesson||null
 chosen=readLevels(t.levels||code())
 chooseDays(t.dates)
}
function trips(){
 const all=[...records(),...planner()]
 const link=new URL('../',location.href)
 const canTransfer=!chosen.has('Carpet')&&!RES[id].report&&dates.length<=60
 if(canTransfer){
  link.searchParams.set('resort',id);link.searchParams.set('dates',dates.slice(0,60).join(','));link.searchParams.set('levels',code())
  if(lesson)link.searchParams.set('lesson',lesson.start+'-'+lesson.end)
 }
 show('🗓️ Trips','<button class="primary" id="new">Save current trip</button>'+all.map(t=>'<div class="record"><button>'+esc(t.label||name(t.id))+'<small>'+name(t.id)+' · '+period(t.dates)+' '+t.dates[0].slice(0,4)+'</small></button>'+(t.external?'<a href="../">Planner ↗</a>':'<button>Edit</button>')+'</div>').join('')+'<p>Saved on this device</p><a href="'+esc(link.href)+'">'+(canTransfer?'View in planner':'Open planner')+' ↗</a>')
 $('new').onclick=()=>edit(null)
 document.querySelectorAll('.record').forEach((r,i)=>{r.firstChild.onclick=()=>openTrip(all[i]);if(!all[i].external)r.lastChild.onclick=()=>edit(all[i])})
}
$('trips').onclick=trips
const cache=new Map(), requests=new Map()
const local=n=>new Date(n).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:RES[id].tz})
const clock=s=>(Number(s.slice(0,2))%12||12)+(s.endsWith(':00')?'':s.slice(2))
const reportPal=id=>['boyne','highlands'].includes(id)
const reportTime=(label,t,usable,retain=false)=>{
 if(!Number.isFinite(t)||t>Date.now()+60000||(!usable&&!retain))return ''
 const d=localDay(t,RES[id].tz)
 return '<span class="'+(!usable||Date.now()-t>7200000?'warn':'')+'">'+(!usable?'Last ':'')+label+' '+(d!==today()?fmt(d)+' ':'')+local(t)+'</span>'
}
const arrow=k=>'<svg class="dir" aria-hidden="true"><use href="#'+k+'"/></svg>'
function liftList(state,feed){
 const summary=summaryLevels(chosen),timeCol=state.rows.some(r=>r.hours),waitCol=state.rows.some(r=>r.wait!=null)
 const counts=(dir,title)=>{
  const group=summary.map(t=>[t,dir.count(t)]).filter(([,n])=>n>0)
  return group.length?'<span class="counts">'+arrow(title==='In'?'up':'down')+group.map(([t,n])=>'<span class="c'+t+'" aria-label="'+title+' '+t+' '+n+'">'+n+'</span>').join('')+'</span>':''
 }
 const runs=state.rows.some(r=>counts(r.incoming,'In')||counts(r.outgoing,'Out'))
 const seats=state.rows.some(r=>seatCount(r.l))
 const ride=state.rows.some(r=>published(id,r.l))
 const cols=[['Lift','minmax(0,1fr)'],seats&&['Seats','37px'],ride&&['Ride','36px'],timeCol&&['Hours','var(--hours)'],waitCol&&['Wait','var(--wait)'],runs&&['Runs','max-content']].filter(Boolean)
 const width=Math.max(...state.rows.map(r=>[r.incoming,r.outgoing].reduce((n,d)=>{
  const a=summary.map(k=>d.count(k)).filter(x=>x>0)
  return n+(a.length?16+a.join('').length*10+(a.length-1)*4:0)
 },0)))
 document.body.style.setProperty('--cols',cols.map(([k,v])=>k==='Runs'?Math.max(36,width)+'px':v).join(' '))
 $('head').innerHTML=cols.map(([k])=>'<span>'+k+'</span>').join('')
 const expanded=new Set([...document.querySelectorAll('#list details[open]')].map(d=>d.id))
 function list(dir,label){
  const names=filtersFor(id).filter(t=>chosen.has(t)).flatMap(t=>dir.open.filter(x=>x.level===t)).map(t=>'<span class="c'+t.level+'">'+esc(t.name)+'</span>');
  return !names.length?'':'<div class="group"><b>'+label+'</b> '+(names.join(' · ')||'')+'</div>';
 }
 const areas=new Map();
 let best=null;
 for(const row of state.rows){
  const {l,status,hours,wait,incoming,outgoing}=row;
  const hoursText=id===pilot.id&&status==='Unknown'?'—':({'Closed':'Closed','On hold':'Hold','Delayed':'Delay','Scenic Only':'Scenic'})[status]||(hours?hours.map(clock).join('–'):'');
  const title=status==='Unknown'?(id===pilot.id?'Unavailable':'Unconfirmed'):status;
  const duration=published(id,l)
  const qualifier=duration?.[2]==='<'?'&lt;':''
  const spec=[types[l.type],l.type==='carpet'?'1 rider':l.capacity&&l.capacity+' seats',l.lengthM&&l.lengthM+' m long',l.verticalM&&l.verticalM+' m vertical'].filter(Boolean).join(' · ');
  const html='<details id="row-'+l.id+'"><summary class="grid '+status.replace(' ','')+'"><span class="name"><i role="img" aria-label="'+title+'" title="'+title+'"></i>'+icon(l.type)+'<span>'+esc(l.shortName)+'</span></span>'+
   (seats?'<span>'+(seatCount(l)||'')+'</span>':'')+(ride?'<span>'+(duration?qualifier+Math.round(duration[0])+'m':'')+'</span>':'')+
   (timeCol?'<span>'+hoursText+'</span>':'')+(waitCol?'<span>'+(wait==null?'':wait+'m')+'</span>':'')+
   (runs?'<span class="runs">'+counts(incoming,'In')+counts(outgoing,'Out')+'</span>':'')+'</summary><div class="info"><strong>'+esc(l.name)+'</strong> · '+title+(hours?' · '+hours.join('–'):'')+'<p>'+spec+'</p>'+(duration?'<a target="_blank" rel="noopener" href="'+duration[1]+'">Published ride · '+qualifier+duration[0]+' min ↗</a>':'')+
   (l.role==='transport'?'Transfer only':list(incoming,'In')+list(outgoing,'Out')+list({open:row.planned},'Scheduled out'))+'</div></details>';
  if(!areas.has(l.area))areas.set(l.area,[]);
  const {rank,n,recommended}=priority(row,chosen);
  if(recommended&&(!best||rank<best.rank))best={rank,n,l,status,hours};
  areas.get(l.area).push({status,rank,html});
 }
 $('list').innerHTML=[...areas].sort((a,b)=>Math.min(...a[1].map(x=>x.rank))-Math.min(...b[1].map(x=>x.rank))).map(([area,rows])=>{
  const known=rows.filter(r=>r.status!=='Unknown'),open=known.filter(r=>r.status==='Open').length;
  const scheduled=known.filter(r=>r.status==='Scheduled').length;
  const scenic=known.filter(r=>r.status==='Scenic Only').length;
  const closed=id===pilot.id?rows.filter(r=>r.status==='Closed').length:0;
  const note=known.length?open+'/'+rows.length+' open'+(closed?' · '+closed+' closed':'')+(scenic?' · '+scenic+' scenic':'')+(scheduled?' · '+scheduled+' scheduled':'')+(known.length<rows.length?' · '+(rows.length-known.length)+(id===pilot.id?' unavailable':' unknown'):''):id===pilot.id?'Unavailable':'No status';
  return '<h2>'+esc(area)+'<span>'+note+'</span></h2>'+rows.sort((a,b)=>a.rank-b.rank).map(x=>x.html).join('');
 }).join('');
 if(best){
  const {l,n,status,hours}=best
  const pick=$('pick')
  const label=status==='Open'?'Open now':'Scheduled '+hours[0]
  pick.textContent=(day===today()?'':'Today · ')+label+' · '+l.shortName+' · '+n+(n===1?' matching run':' matching runs')+' from top'
  pick.hidden=false
  pick.onclick=()=>{
   const detail=$('row-'+l.id)
   detail.open=true
   detail.querySelector('summary').focus({preventScroll:true})
   detail.scrollIntoView({block:'center'})
  }
 }
 for(const id of expanded)if($(id))$(id).open=true;
}
function trailList(state){
 const items=filtersFor(id).filter(k=>chosen.has(k)).map(k=>{
  const rows=state.openRuns.filter(t=>t.level===k).sort((a,b)=>a.name.localeCompare(b.name))
  return rows.length?'<h2>'+dot(k)+' '+labelFor(k)+'<span>'+rows.length+'</span></h2>'+rows.map(t=>'<div class="stat">'+esc(t.name)+(t.advancedBlue?'<small>Advanced blue</small>':t.area?'<small>'+esc(t.area)+'</small>':'')+'</div>').join(''):''
 }).join('')
 $('list').innerHTML=items||(state.pre?'<p>Before opening · No live runs confirmed.</p>':'<p>No open runs confirmed for these levels.</p>')
}
const number=(v,u)=>Number.isFinite(v)?Math.round(v*10)/10+u:''
function paint(){
 const entry=cache.get(id),data=entry?.data,raw=entry?.feed
 const at=Date.now(),enabled=id===pilot.id
 const feed=enabled&&raw?{...raw,liftTime:freshAt(raw.liftTime,at,2)?raw.liftTime:null,
  trailTime:freshAt(raw.trailTime,at,2)?raw.trailTime:null}:raw
 const state=data?model(data,feed,at,chosen):null,live=state?.valid
 const future=day!==today(),operating=tab!=='weather'
 const current=today()
 const terrainFor=d=>project(data,feed,state,d,daynum(d)-daynum(current),tripTerrain(data,feed,state,d,current,at,chosen),lesson,at)
 const snow=enabled?snowReport(entry?.report,id,at):null
 const ops=enabled?operations(feed,state,at):null
 let recent=null
 if(enabled&&ops){
  const key='ski.brighton.lastSession.v1',saved=get(key,null)
  recent=remember(ops,saved,at)
  if(recent!==saved)put(key,recent)
 }
 function scoreFor(d,v=terrainFor(d)){
  const base=outlook(id,d,[...chosen],lesson,enabled?null:v,enabled)
  if(!enabled)return base
  const days=daynum(d)-daynum(current)
  const {w,anchor,tz,wet,stop}=sessionWeather(id,d,lesson,at)
  const hist=days>=0&&days<=15?weatherHistory(w,anchor,at,tz,wet,stop):null
  const result=assess({climate:base.climate,plan:datedPlan(data,feed,d,at),lesson,snow,hist,ops,recent,metrics:base.metrics,view:v,days,chosen:[...chosen]})
  return {...base,...result,hist}
 }
 const nextSession=enabled&&rolling&&day===current&&ops?.ended
 const target=nextSession?add(current,1):day
 const extended=enabled&&daynum(target)-daynum(current)>=8
 const distant=enabled&&daynum(target)-daynum(current)>14
 const view=terrainFor(target),q=scoreFor(target,view),m=q.metrics
 ;[...$('days').children].forEach((b,i)=>{
  const result=dates[i]===day?q:scoreFor(dates[i])
  b.lastChild.textContent=result.index!=null?'Cond '+result.index:result.blocked&&!enabled?'—':result.score?(result.mode==='Estimate'||result.mode==='Estimated'||result.kind!=='forecast'?'~':'')+result.score:''
 })
 const stat=(label,v)=>v?'<div>'+v+'<small>'+label+'</small></div>':''
 const score=enabled?'<div><strong>'+(q.score??q.index??'—')+'</strong><small>'+q.mode+'</small></div>':q.blocked?'<div><strong>—</strong><small>Unavailable</small></div>':q.score?'<div><strong>'+q.score+'</strong><small>'+(q.mode||{forecast:'Outlook',history:'Historical',weekly:'Weekly',seasonal:'Seasonal',blend:'Blended'}[q.kind]||'Score')+'</small></div>':''
 $('stats').innerHTML=score+stat('High',number(q.high,'°C'))+stat('Snow',number(m?.snow,' cm'))+stat('Gusts',number(m?.gust,' km/h'))||'<span class="hint">'+(entry?.loading?'Checking forecast…':q.reason?esc(q.reason):'Forecast unavailable for '+fmt(day))+'</span>'
 $('overview').textContent=future?fmt(day)+(operating?' · Operations below are for today':' · '+(q.kind==='history'?'Historical outlook':'Weather outlook')):live?(state.note||'Awaiting today’s report').replace(/(\d+) open/,(_,n)=>n+' '+(n==='1'?'lift':'lifts')+' open'):requests.has(id)?'Checking lift report…':'No current lift report'
 if(q.blocked&&!future)$('overview').textContent=q.reason.split(' · ')[0]
 $('pick').hidden=true
 $('pick').onclick=null
 const evidence=future?'':state?.pre?'Before opening · ':state?.valid?'Today · ':''
 const checked=state?.liftFresh&&state.trailFresh?local(feed.checked):''
 const stampNote=!future&&tab==='weather'&&q.mode&&q.mode!=='Weather only'&&checked?
  ' · Lift report '+local(feed.liftTime)+' · Trail report '+local(feed.trailTime)+' · Checked '+checked+' local':''
 const source=!enabled&&q.mode==='Estimated'?' · Today’s report '+local(view.sourceTime)+' local':''
 $('basis').textContent=q.reason?evidence+q.reason+stampNote+source:!future&&state?.pre?'Scheduled terrain · Opening unconfirmed':''
 if(enabled){
  const flag=q.confidence==='Insufficient'?'Limited evidence':q.confidence+' confidence'
  const signals=q.signals
  $('basis').textContent=(signals?'Confidence · Lifts '+signals.lifts.toLowerCase()+' · Terrain '+signals.terrain.toLowerCase()+' · Weather '+signals.weather.toLowerCase():flag)+' · '+q.reason
  if(nextSession)$('overview').textContent='Today ended · Tomorrow’s outlook'+(operating?' · Today’s report below':'')
  if(future){
   let headline=fmt(day)
   if(day===add(current,1)&&!view?.scheduled){
    const next=ops?.nextLifts
    const names=next?.filter(r=>r.expected&&r.possible.some(t=>chosen.has(t.level))).map(r=>r.l.shortName)
    headline=next?'Expected tomorrow · '+(names.join(', ')||'No matching lifts verified'):'Tomorrow · Lift outlook unavailable'
   }
   $('overview').textContent=headline+(q.index!=null?' · Conditions outlook only':operating&&!distant?' · Operations below are for today':'')
  }
 }
 $('conditions').textContent=tab==='weather'&&!extended?conditions(feed,state):''
 $('head').innerHTML='';$('notice').innerHTML=''
 if(distant&&operating){
  $('list').innerHTML='<p>'+fmt(target)+' · '+(q.blocked?esc(q.reason):q.terrain?'Scheduled terrain summarized above':'No confirmed '+(tab==='lifts'?'lift':'trail')+' schedule')+'</p>'
  return
 }
 if(tab==='weather'){
  $('notice').textContent=q.stamp?'Forecast retrieved '+local(q.stamp)+' local':''
  const rows=[['Low / high',[number(q.low,'°C'),number(q.high,'°C')].filter(Boolean).join(' / ')],['Snowfall',number(m?.snow,' cm')],['Previous 72h snow',number(m?.snow72,' cm')],['Peak gusts',number(m?.gust,' km/h')],['Rain',number(m?.rain,' mm')],['Snowmaking window',number(m?.making,' h')]]
  if(enabled){
   const h=extended?null:q.hist
   if(q.index!=null)rows.push(['Conditions outlook',q.index+' / 100'])
   const cm=x=>x==null?'—':x+' cm'
   if(snow&&!extended){
    rows.push(['Reported base',cm(snow.base)],['Snow · 24h / 48h / 7d',snow.totals.map(x=>x??'—').join(' / ')+' cm'],['Snow report · local',fmt(localDay(snow.observedAt,RES[id].tz))+' '+local(snow.observedAt)])
   }
   if(h)rows.push(['Model history',h.hours+' h past · '+h.forecastHours+' h forecast'],['Weighted thaw · '+(h.hours+h.forecastHours)+'h',number(h.thaw+h.projectedThaw,' °C·h')],['Overnight freeze',h.freeze+' h'],['Overnight snowmaking potential',number(h.possibleMaking,' h')])
   if(q.signals)rows.push(['Trail fit · 75%',Math.round(q.terrain.runFit*100)+'%'],['Lift fit · 25%',q.terrain.liftFit==null?'—':Math.round(q.terrain.liftFit*100)+'%'])
   if(q.quality)rows.push(['Conditions · terrain',Math.round(q.quality.value*100)+' · '+Math.round(q.terrain.value*100)])
  }
  $('list').innerHTML='<h2>'+fmt(target)+'<span>'+esc(name(id))+'</span></h2>'+rows.filter(r=>r[1]).map(([l,v])=>'<div class="stat">'+l+'<b>'+v+'</b></div>').join('')+(m||extended&&q.blocked?'':'<p>'+(entry?.loading?'Checking forecast…':q.climate?'Based on nearby calendar dates in prior years. Daily weather unavailable.':q.kind==='history'?'Historical score only. Daily weather is outside the forecast window.':'No daily forecast available.')+'</p>')
  return
 }
 if(!data){$('list').innerHTML='<p>'+(requests.has(id)?'Checking report…':'Lift inventory unavailable')+'</p>';return}
 const retain=reportPal(id)&&feed?.resort===id
 const stamp=(!live&&!retain)?'Report unavailable':feed.retrievedOnly?'Map checked '+local(feed.checked):feed.liftTime===feed.trailTime?reportTime('Report',feed.liftTime,state.liftFresh,retain):[reportTime('Lifts',feed.liftTime,state.liftFresh,retain),reportTime('Trails',feed.trailTime,state.trailFresh,retain)].filter(Boolean).join(' · ')
 $('notice').innerHTML='<span>Today · '+(stamp||'No current report')+((live||retain)&&stamp?' '+({Denver:'MT',Vancouver:'PT'}[RES[id].tz.split('/')[1]]||'ET'):'')+'</span>'+(tab==='lifts'&&chosen.size>summaryLevels(chosen).length?'<span>'+summaryLevels(chosen).filter(t=>t!=='Carpet').map(t=>'<b class="c'+t+'">'+labelFor(t)+'</b>').join(' / ')+'</span>':'')
 if(tab==='lifts')liftList(state,feed)
 else trailList(state)
}
function frame(){
 sync()
 $('resort').textContent=name(id)
 $('date').textContent=dates.length>1?period(dates):day===today()?'Today':day===add(today(),1)?'Tomorrow':fmt(day)
 $('report').href=RES[id].report||cache.get(id)?.data?.sources.report||'../lifts/?resort='+id
 $('filters').hidden=false
 const options=filtersFor(id)
 $('filters').classList.toggle('with-carpet',id===pilot.id)
 $('filters').innerHTML=options.map(l=>'<button aria-pressed="'+chosen.has(l)+'">'+dot(l).replace('role="img"','aria-hidden="true"')+labelFor(l)+'</button>').join('')
 ;[...$('filters').children].forEach((b,i)=>b.onclick=()=>{
  const t=options[i]
  if(chosen.has(t))chosen.delete(t);else chosen.add(t)
  if(!chosen.size)(id===pilot.id?['Green','Blue']:levels).forEach(x=>chosen.add(x))
  frame();$('filters').children[i].focus({preventScroll:true})
 })
 $('days').innerHTML=dates.length>1?dates.map(d=>'<button aria-pressed="'+(day===d)+'">'+fmt(d)+'<b></b></button>').join(''):''
 ;[...$('days').children].forEach((b,i)=>b.onclick=()=>{day=dates[i];tab='weather';frame()})
 $('days').querySelector('[aria-pressed=true]')?.scrollIntoView({inline:'nearest',block:'nearest'})
 nav.hidden=false
 nav.innerHTML=tabs.map(k=>'<button role="tab" aria-selected="'+(k===tab)+'">'+k[0].toUpperCase()+k.slice(1)+'</button>').join('')
 ;[...nav.children].forEach((b,i)=>b.onclick=()=>{tab=tabs[i];frame();nav.children[i].focus({preventScroll:true})})
 paint()
}
async function json(path){
 const r=await fetch(path,{credentials:'omit',signal:AbortSignal.timeout(17000)})
 if(!r.ok)throw Error('Report unavailable')
 return r.json()
}
function activate(force=false){
 const k=id

 if(!cache.has(k))cache.set(k,{})
 const e=cache.get(k)
 if(k===pilot.id&&!e.snowPending&&(force||!e.snowAttempt||Date.now()-e.snowAttempt>=900000)){
  e.snowAttempt=Date.now()
  e.snowPending=json(pilot.reports+k+'/snow').then(r=>{if(snowReport(r,k,Date.now()))e.report=r})
   .catch(()=>{}).finally(()=>{e.snowPending=null;if(id===k)paint()})
 }
 if(!requests.has(k)&&(force||!e.feed||Date.now()-e.feed.checked>=300000)){
  const task=Promise.all([e.data||inventory(k,RES)||json('../data/lifts/'+k+'.json'),json(api+k).catch(()=>null)]).then(([data,feed])=>{
   if(data.resort===k)e.data=data
   e.feed=feed?.resort===k&&Array.isArray(feed.lifts)&&Array.isArray(feed.trails)?feed:reportPal(k)?e.feed||null:null
  }).catch(()=>{if(!reportPal(k))e.feed=null}).finally(()=>{
   requests.delete(k)
   if(k===id){
    if(e.data)$('report').href=e.data.sources.report
    if(!e.feed&&tab!=='weather'){tab='weather';frame()}else paint()
   }
  })
  requests.set(k,task)
 }
 e.loading=true
 frame()
 update(k,k===pilot.id?[...new Set([...dates,add(today(),1)])]:dates,()=>{if(id===k)paint()},k===pilot.id?pilot.historyDays:4).finally(()=>{e.loading=false;if(id===k)paint()})
}
let touch
$('body').ontouchstart=e=>touch=e.touches.length===1?e.touches[0]:null
$('body').ontouchend=e=>{
 if(!touch||nav.hidden)return
 const t=e.changedTouches[0],dx=t.clientX-touch.clientX,dy=t.clientY-touch.clientY
 if(Math.abs(dx)>55&&Math.abs(dx)>2*Math.abs(dy)){
  tab=tabs[Math.max(0,Math.min(2,tabs.indexOf(tab)-Math.sign(dx)))];frame()
 }
 touch=null
}
$('refresh').onclick=()=>activate(true)
let last=Date.now()
function tick(){
 if(document.hidden)return
 if(rolling&&day!==today()){chooseDays([today()],true);return}
 if(Date.now()-last>=300000){last=Date.now();activate()}else paint()
}
document.addEventListener('visibilitychange',tick);setInterval(tick,30000)
activate()
