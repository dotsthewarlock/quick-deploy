// ==UserScript==
// @name         Edsby Diagnostic Companion (Private pilot)
// @namespace    labs.private.edsby-diagnostics
// @version      0.2.4
// @description  Local activity reader and guarded categorical diagnostics.
// @match        https://publicboard.edsby.com/*
// @noframes
// @grant        none
// @run-at       document-idle
// ==/UserScript==
(() => {
'use strict';
const VERSION='0.2.4', LIMIT=5000, BYTES=2097152, SUSPEND_MS=10000, PREF='labs.edsby.pilot.mode';
if(window.top!==window.self||location.origin!=='https://publicboard.edsby.com')return;
const ROUTES=Object.freeze({BaseParent:['home','HOME'],BaseParentChild:['child-activity','CHILD'],Place:['place','PLACE'],CourseSafe:['course-safe','SAFE'],Course:['course','COURSE'],Messages:['messages','MSG'],School:['school','SCHOOL'],District:['district','DISTRICT'],Calendar:['calendar','CAL'],Search:['search','SEARCH']});
const PC=Object.freeze(Object.fromEntries([...Object.values(ROUTES),['other','OTHER'],['auth','AUTH'],['unknown','UNK']]));
const pages=[...Object.values(ROUTES).map(x=>x[0]),'other'],modes=['aggressive','normal','off'];
const routeCategory=path=>{
 const family=path.match(/^\/p\/([A-Za-z][A-Za-z0-9_-]*)(?:\/[^/]+)*\/?$/)?.[1];
 if(!family)return 'unknown';
 if(/^(?:BasePublic|BaseLogin|BaseLogout|Login|LogIn|Logout|LogOut|Auth|Authentication|SignIn|SignOut|SSO|OAuth|Password|ResetPassword|ForgotPassword|Register|Registration|AccountRecovery)/i.test(family))return 'auth';
 return Object.hasOwn(ROUTES,family)&&/^\/p\/[^/]+\/[0-9]+\/?$/.test(path)?ROUTES[family][0]:'other';
};
// Corroborating navigation signals observed in the browser's page representation.
// Actual native DOM behavior and server-session validity are NOT verified.
const loginPresent=()=>!!document.querySelector('input[type="password"],input[autocomplete="current-password"],input[aria-label="Log In" i]');
const navPresent=family=>{
 const a=document.querySelector('a[href^="/p/'+family+'/"],a[href^="https://publicboard.edsby.com/p/'+family+'/"]');
 if(!a||!a.isConnected)return false;
 try{const u=new URL(a.getAttribute('href'),location.origin);return u.origin===location.origin&&new RegExp('^/p/'+family+'/[0-9]+/?$').test(u.pathname)}catch{return false}
};
// Native mobile controls are corroborating signals, never an authentication credential.
const mobileMessages=()=>!!document.querySelector('.xds-MasterMobileControls-tabBar .MasterMobileControls-messages[role="navigation"][aria-label="Messages"]');
const mobileAccount=()=>!!document.querySelector('.UserSidebar-wrap-controls .xds-controls-sidebar-wrap-controls-profile[role="link"][aria-label="Profile"],.UserSidebar-wrap-controls .xds-controls-sidebar-wrap-controls-logout[role="button"]');
const page=()=>routeCategory(location.pathname);
const profileOK=()=>navPresent('Profile')||(mobileMessages()&&mobileAccount());
const messagesOK=()=>navPresent('Messages')||mobileMessages();
// Observed mobile Home is a non-anchor navigation control. Require the
// corroborating Messages control in the same bar and native account control.
// This is a child-context signal only, not proof of server authentication.
const mobileParent=()=>page()==='child-activity'&&mobileAccount()&&Array.from(document.querySelectorAll('.xds-MasterMobileControls-tabBar')).some(bar=>bar.querySelector('.MasterMobileControls-home[role="navigation"][aria-label="Home"]')&&bar.querySelector('.MasterMobileControls-messages[role="navigation"][aria-label="Messages"]'));
const parentOK=()=>navPresent('BaseParent')||mobileParent();
const guards=()=>({body:document.body?.isConnected?'OK':'NO',route:PC[page()],login:loginPresent()?'YES':'NO',profile:profileOK()?'OK':'NO',messages:messagesOK()?'OK':'NO',parent:page()==='home'?'NA':parentOK()?'OK':'NO'});
// Preserve the accepted predicates; expose only fixed categorical results.
const auth=()=>!document.body?.isConnected||!pages.includes(page())||loginPresent()||!profileOK()||!messagesOK()||(page()!=='home'&&!parentOK());
if(document.querySelector('[data-labs-diagnostics]'))return;
const SCHEMA={"$schema":"https://json-schema.org/draft/2020-12/schema","type":"object","additionalProperties":false,"required":["schemaVersion","scriptVersion","events","droppedEvents","mode","snapshotId"],"properties":{"schemaVersion":{"const":4},"scriptVersion":{"const":"0.2.4"},"droppedEvents":{"type":"integer","minimum":0},"events":{"type":"array","maxItems":5000,"items":{"type":"object","additionalProperties":false,"required":["seq","elapsedMs","type","page","metrics"],"properties":{"seq":{"type":"integer","minimum":1},"elapsedMs":{"type":"integer","minimum":0},"type":{"enum":["mode","transition","timing","error","heartbeat","action","growth","recovery"]},"page":{"enum":["home","child-activity","place","course-safe","course","messages","school","district","calendar","search","other"]},"metrics":{"type":"object"}},"allOf":[{"if":{"properties":{"type":{"const":"transition"}}},"then":{"properties":{"metrics":{"type":"object","properties":{"from":{"enum":["home","child-activity","place","course-safe","course","messages","school","district","calendar","search","other"]}},"required":["from"],"additionalProperties":false}}}},{"if":{"properties":{"type":{"const":"error"}}},"then":{"properties":{"metrics":{"type":"object","properties":{"code":{"const":"timing-failure"}},"required":["code"],"additionalProperties":false}}}},{"if":{"properties":{"type":{"const":"mode"}}},"then":{"properties":{"metrics":{"type":"object","properties":{"mode":{"enum":["aggressive","normal","off"]}},"required":["mode"],"additionalProperties":false}}}},{"if":{"properties":{"type":{"const":"timing"}}},"then":{"properties":{"metrics":{"type":"object","properties":{"kind":{"enum":["sample","visible","hidden"]},"categoryAgeMs":{"type":"integer","minimum":0,"maximum":1000000}},"required":["kind","categoryAgeMs"],"additionalProperties":false}}}},{"if":{"properties":{"type":{"const":"heartbeat"}}},"then":{"properties":{"metrics":{"type":"object","properties":{"intervalMs":{"type":"integer","minimum":0,"maximum":1000000},"driftMs":{"type":"integer","minimum":0,"maximum":1000000},"elements":{"type":"integer","minimum":0,"maximum":100000},"imageElements":{"type":"integer","minimum":0,"maximum":100000},"documentCandidates":{"type":"integer","minimum":0,"maximum":100000},"olderControl":{"type":"integer","minimum":0,"maximum":1}},"required":["intervalMs","driftMs","elements","imageElements","documentCandidates","olderControl"],"additionalProperties":false}}}},{"if":{"properties":{"type":{"const":"action"}}},"then":{"properties":{"metrics":{"type":"object","properties":{"code":{"enum":["older-posts","native-navigation"]}},"required":["code"],"additionalProperties":false}}}},{"if":{"properties":{"type":{"const":"growth"}}},"then":{"properties":{"metrics":{"type":"object","properties":{"elapsedMs":{"type":"integer","minimum":0,"maximum":10000},"before":{"type":"integer","minimum":0,"maximum":100000},"after":{"type":"integer","minimum":0,"maximum":100000},"imageBefore":{"type":"integer","minimum":0,"maximum":100000},"imageAfter":{"type":"integer","minimum":0,"maximum":100000},"result":{"enum":["settled","unchanged","timeout"]}},"required":["elapsedMs","before","after","imageBefore","imageAfter","result"],"additionalProperties":false}}}},{"if":{"properties":{"type":{"const":"recovery"}}},"then":{"properties":{"metrics":{"type":"object","properties":{"durationMs":{"type":"integer","minimum":0,"maximum":1000000},"guardMask":{"type":"integer","minimum":0,"maximum":63},"bufferCleared":{"type":"integer","minimum":0,"maximum":1}},"required":["durationMs","guardMask","bufferCleared"],"additionalProperties":false}}}}]}},"mode":{"enum":["aggressive","normal","off"]},"snapshotId":{"type":"string","pattern":"^snapshot-[0-9]+$"}}};
const int=(v,max=1000000)=>Math.max(0,Math.min(max,Math.floor(Number.isFinite(v)?v:0)));

const host=document.createElement('aside');host.setAttribute('data-labs-diagnostics','1');
const css=document.createElement('style');css.textContent='[data-labs-diagnostics]{position:fixed;bottom:12px;right:12px;width:min(380px,calc(100vw - 24px));max-height:80vh;display:flex;flex-direction:column;gap:6px;overflow:hidden;z-index:2147483640;box-sizing:border-box;padding:12px;border:1px solid #777680;border-radius:20px;background:#faf8ff;color:#1b1b21;font:14px/1.4 system-ui;box-shadow:0 3px 12px #0003;color-scheme:light dark}[data-labs-diagnostics] *{box-sizing:border-box}[data-labs-companion-header]{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;flex:none}[data-labs-companion-header] button[aria-expanded=true]{font-weight:600;text-decoration:underline;text-underline-offset:3px}[data-labs-companion-body]{flex:0 1 auto;min-height:0;overflow:auto;padding:3px}[data-labs-diagnostics] pre[aria-label="Compact diagnostic summary"]{flex:none;max-width:100%;height:60px!important;margin:0!important}[data-labs-diagnostics] h2{font:600 17px/1.3 system-ui;margin:0}[data-labs-diagnostics] p{margin:6px 0}[data-labs-diagnostics] div{display:flex;gap:6px;flex-wrap:wrap}[data-labs-diagnostics] button{min-height:48px;border:1px solid #465d92;border-radius:100px;padding:6px 12px;color:#30477d;background:transparent;font:inherit;cursor:pointer}[data-labs-diagnostics] button[aria-pressed=true],[data-labs-diagnostics] button.primary{background:#465d92;color:white}[data-labs-diagnostics] button:focus-visible,[data-labs-diagnostics] pre:focus-visible{outline:3px solid #465d92;outline-offset:2px}[data-labs-diagnostics] button:disabled{opacity:.55;cursor:default}[data-labs-diagnostics] pre{height:80px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;margin:8px 0;padding:6px;background:#eeedf5;color:#1b1b21;border-radius:8px;font:11px/1.3 monospace}[data-labs-diagnostics] [hidden]{display:none!important}@media(prefers-color-scheme:dark){[data-labs-diagnostics]{background:#222229;color:#e5e1e9;border-color:#aaa8b4}[data-labs-diagnostics] pre{background:#303038;color:#e5e1e9}[data-labs-diagnostics] button{color:#d8e2ff;border-color:#b0c6ff}[data-labs-diagnostics] button[aria-pressed=true],[data-labs-diagnostics] button.primary{background:#b0c6ff;color:#142e60}[data-labs-diagnostics] button:focus-visible,[data-labs-diagnostics] pre:focus-visible{outline-color:#b0c6ff}}';
host.append(css);
const el=(tag,text,parent)=>{const n=document.createElement(tag);n.textContent=text;parent.append(n);return n};
const bootAt=performance.now();
let startupChecks=0;
const readiness=(reason,recording=false,count=0,lastEventAgeMs=null)=>({schemaVersion:2,guards:guards(),startupChecks,scriptVersion:VERSION,boot:'OK',scope:'PRIVATE',permission:'USER_ATTESTED',auth:['AUTH_WAIT','AUTH_LOCKED'].includes(reason)?'WAIT':(['UNKNOWN','SUSPENDED','SUSPENSION_EXPIRED','VERIFYING','STARTUP','STARTUP_TIMEOUT','LOCKED'].includes(reason)?'UNKNOWN':'CONTEXT_ONLY'),reason,recording:recording?'ON':'OFF',eventCount:count,lastEventAgeMs,heartbeatMs:int(performance.now()-bootAt,Number.MAX_SAFE_INTEGER)});
const readyText=r=>'BOOT '+r.boot+' | SCOPE '+r.scope+' | LIVE '+r.permission+' | AUTH '+r.auth+' | REC '+r.recording+' | '+r.reason+' | N='+r.eventCount+' | LAST='+ (r.lastEventAgeMs===null?'NONE':r.lastEventAgeMs+'ms')+' | HB='+r.heartbeatMs+'ms'+' | '+Object.entries(r.guards).map(([k,v])=>k.toUpperCase()+'='+v).join(' ')+' | CHECKS='+r.startupChecks;
const save=(blob,name)=>{const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
const readinessActions=(parent,get,feedback)=>{
 const action=(label,fn)=>{const b=el('button',label,parent);b.type='button';b.addEventListener('click',e=>{if(e.isTrusted)fn(e)})};
 action('Copy readiness',async()=>{try{await navigator.clipboard.writeText(JSON.stringify(get()));feedback.textContent='Readiness copied'}catch{feedback.textContent='Use readiness JSON instead'}});
 action('Readiness JSON',()=>save(new Blob([JSON.stringify(get())],{type:'application/json'}),'edsby-readiness-v2.json'));
};
const explicitAuth=()=>page()==='auth'||loginPresent();
// One stable panel and one document-local lifecycle. No content persistence.
let consented=true,mode='aggressive';try{const stored=localStorage.getItem(PREF);if(modes.includes(stored))mode=stored}catch{}
let events=[],dropped=0,seq=0,rev=0,size=2,origin=performance.now(),lastPage=page(),pageAt=origin,paintTimer=0,locked=false;
let heartbeat=0,lastPoll=0,suspendedAt=null,started=false,terminal=false,expired=false;
let loginWait=false,verifyAt=null,verifyPath=null;
let gapMask=0,guardTransitions=0,lastBeat=0,drift=0,lastCounts=null,pending=null,lastObservation='NONE',lastGuardMask=null;
let activityClear=()=>{},activitySync=()=>{};
const guardMask=()=>{const g=guards();return (g.body==='NO'?1:0)|(!pages.includes(page())?2:0)|(g.login==='YES'?4:0)|(g.profile==='NO'?8:0)|(g.messages==='NO'?16:0)|(g.parent==='NO'?32:0)};
const listeners=new AbortController();
const currentReason=()=>terminal?'AUTH_LOCKED':explicitAuth()?'AUTH_WAIT':started&&(auth()||suspendedAt!==null)?(expired?'SUSPENSION_EXPIRED':'SUSPENDED'):!started?(loginWait&&!auth()?'VERIFYING':expired?'STARTUP_TIMEOUT':'STARTUP'):mode==='off'?'MODE_OFF':'RECORDING';
const currentReadiness=()=>readiness(currentReason(),active(),events.length,events.length?int(performance.now()-origin-events[events.length-1].elapsedMs,Number.MAX_SAFE_INTEGER):null);

const header=el('header','',host);header.setAttribute('data-labs-companion-header','1');
el('h2','Edsby Companion',header);
const tabs=el('div','',header);
const activityLauncher=el('button','Activity',tabs);activityLauncher.type='button';activityLauncher.setAttribute('aria-expanded','true');
const launcher=el('button','Diagnostics',tabs);launcher.type='button';launcher.setAttribute('aria-expanded','false');
const scrollBody=el('section','',host);scrollBody.setAttribute('data-labs-companion-body','1');
const activityPanel=el('section','',scrollBody);activityPanel.setAttribute('aria-label','Activity reader');
const compact=el('pre','',host);compact.setAttribute('aria-label','Compact diagnostic summary');compact.style.height='48px';compact.style.margin='4px 0';compact.tabIndex=0;
const panel=el('section','',scrollBody);panel.setAttribute('aria-label','Edsby Diagnostics');panel.hidden=true;
el('h2','Edsby Diagnostics v'+VERSION,panel);el('p','Personal-use pilot | context signals only',panel);
const group=el('div','',panel);group.setAttribute('role','group');group.setAttribute('aria-label','Logging mode');
const status=el('p','',panel);status.setAttribute('role','status');
const readyStatus=el('p','',panel);readyStatus.setAttribute('aria-label','Diagnostic readiness');
const pre=el('pre','',panel);pre.setAttribute('aria-label','Recent sanitized diagnostics');pre.tabIndex=0;
const controls=el('div','',panel);const feedback=el('p','',panel);feedback.setAttribute('role','status');
const button=(label,fn,parent=controls)=>{const b=el('button',label,parent);b.type='button';b.addEventListener('click',e=>{if(e.isTrusted)fn(e)});return b};
const active=()=>consented&&started&&!locked&&!terminal&&!auth()&&mode!=='off'&&suspendedAt===null;
// Diagnostic exports never grant activity access or authorize new observation.
const canExport=()=>started&&!locked&&!terminal&&!explicitAuth()&&(
 (suspendedAt===null&&!auth())||
 (suspendedAt!==null&&!expired&&events.length>0&&performance.now()-suspendedAt<SUSPEND_MS)
);
const snapshotId=()=> 'snapshot-'+rev;
const MC=Object.freeze({aggressive:'AGG',normal:'NRM',off:'OFF'});
const line=e=>{const m=e.metrics,p=PC[e.page];let code,detail='';switch(e.type){
case 'mode':code='PG';detail='MODE='+MC[m.mode];break;
case 'transition':code='NAV';detail='FROM='+PC[m.from];break;
case 'timing':code='TIM';detail='K='+({sample:'SMP',visible:'VIS',hidden:'HID'}[m.kind])+' AGE_MS='+m.categoryAgeMs;break;
case 'error':code='ERR';detail='OBS';break;
case 'heartbeat':code='HB';detail='I='+m.intervalMs+' DRIFT='+m.driftMs+' EL='+m.elements+' IMG='+m.imageElements+' DOC='+m.documentCandidates+' OLDER='+m.olderControl;break;
case 'action':code='ACT';detail=m.code;break;
case 'growth':code='GROW';detail=m.before+'>'+m.after+' IMG='+m.imageBefore+'>'+m.imageAfter+' MS='+m.elapsedMs+' '+m.result;break;
case 'recovery':code='RECOVER';detail='MS='+m.durationMs+' GUARDS='+m.guardMask+' CLEAR='+m.bufferCleared;break;
default:return '';
}return e.seq+' '+code+' '+p+' T='+e.elapsedMs+(detail?' '+detail:'')};
const report=(list=events)=>'EDSBY_DIAGNOSTICS_BEGIN\nV='+VERSION+' MODE='+MC[mode]+' '+snapshotId()+' N='+events.length+' DROP='+dropped+'\n'+list.map(line).join('\n')+'\nEDSBY_DIAGNOSTICS_END';
const recent=()=>{let list=events.slice(-100),s=report(list);while(s.length>12288&&list.length){list.shift();s=report(list)}return s};
const paint=()=>{if(locked)return;status.textContent=mode+' | '+page()+' | '+(currentReason()==='RECORDING'?'Ready':currentReason()==='MODE_OFF'?'Off':currentReason())+' | '+events.length+' events | '+dropped+' dropped';pre.textContent=recent();for(const m of modes){buttons[m].setAttribute('aria-pressed',String(m===mode));buttons[m].disabled=terminal}snap.disabled=!active();for(const b of controls.querySelectorAll('button'))if(['Copy JSON','Export JSON','Export ZIP'].includes(b.textContent))b.disabled=!canExport();paintReadiness();activitySync();};
const paintReadiness=()=>{if(locked)return;const r=currentReadiness();readyStatus.textContent=readyText(r);
const c=active()?lastCounts:null;compact.textContent='EDSBY_COMPACT_BEGIN\nV='+VERSION+' MODE='+MC[mode]+' '+r.reason+' ROUTE='+r.guards.route+' REC='+r.recording+' N='+events.length+' DROP='+dropped+' DX='+(canExport()?(suspendedAt===null?'READY':'RETAINED'):'BLOCKED')+'\nGUARDS='+guardMask()+' CHG='+guardTransitions+' GAP_MS='+(suspendedAt===null?0:int(performance.now()-suspendedAt))+' LAST='+lastObservation+'\nEL='+(c?.elements??'NA')+' IMG='+(c?.imageElements??'NA')+' DOC='+(c?.documentCandidates??'NA')+' OLDER='+(c?.olderControl??'NA')+'\nEDSBY_COMPACT_END';};
const queuePaint=()=>{if(!paintTimer)paintTimer=setTimeout(()=>{paintTimer=0;paint()},120)};
const add=(type,metrics={})=>{
if(!active())return;
let data={};switch(type){
case 'transition':if(!pages.includes(metrics.from))return;data.from=metrics.from;break;
case 'mode':data.mode=mode;break;
case 'timing':data.kind=['sample','visible','hidden'].includes(metrics.kind)?metrics.kind:'sample';data.categoryAgeMs=int(metrics.categoryAgeMs);break;
case 'error':data.code='timing-failure';break;
case 'heartbeat':for(const k of ['intervalMs','driftMs'])data[k]=int(metrics[k]);for(const k of ['elements','imageElements','documentCandidates'])data[k]=int(metrics[k],100000);data.olderControl=int(metrics.olderControl,1);break;
case 'action':if(!['older-posts','native-navigation'].includes(metrics.code))return;data.code=metrics.code;break;
case 'growth':data.elapsedMs=int(metrics.elapsedMs,10000);for(const k of ['before','after','imageBefore','imageAfter'])data[k]=int(metrics[k],100000);data.result=['settled','unchanged','timeout'].includes(metrics.result)?metrics.result:'timeout';break;
case 'recovery':data.durationMs=int(metrics.durationMs);data.guardMask=int(metrics.guardMask,63);data.bufferCleared=int(metrics.bufferCleared,1);break;
default:return;
}
const e={seq:++seq,elapsedMs:int(performance.now()-origin,Number.MAX_SAFE_INTEGER),type,page:page(),metrics:data},cost=JSON.stringify(e).length+1;
while(events.length&&(events.length>=LIMIT||size+cost>BYTES-4096)){size-=JSON.stringify(events.shift()).length+1;dropped++}
events.push(e);size+=cost;rev++;queuePaint();
};
const structure=(force=false)=>{if(!active())return;try{const p=page(),changed=p!==lastPage;if(changed){add('transition',{from:lastPage});lastPage=p;pageAt=performance.now()}if(force||changed)add('timing',{kind:'sample',categoryAgeMs:performance.now()-pageAt})}catch{add('error')}};
const clearBuffer=()=>{pending=null;lastCounts=null;lastObservation='NONE';lastBeat=0;events=[];dropped=0;seq=0;rev++;size=2;origin=performance.now();lastPage=page();pageAt=origin};
const lock=(exiting=false)=>{if(locked)return;activityClear();clearBuffer();gapMask=0;guardTransitions=0;lastGuardMask=null;if(exiting){locked=true;listeners.abort();clearInterval(heartbeat);clearTimeout(paintTimer);host.remove();return}terminal=true;suspendedAt=null;paint()};
const reconcile=()=>{
 if(locked||terminal)return false;
 const now=performance.now();
 if(explicitAuth()){
  if(started){lock();return false}
  if(!loginWait){loginWait=true;activityClear();clearBuffer();gapMask=0;guardTransitions=0;lastGuardMask=null}
  verifyAt=null;verifyPath=null;suspendedAt=null;expired=false;
  if(startupChecks<21)startupChecks++;
  return false
 }
 // Enforce the deadline even when context returns before the next polling tick.
 if(suspendedAt!==null&&!expired&&now-suspendedAt>=SUSPEND_MS){clearBuffer();expired=true}
 const mask=guardMask();
 if(mask!==lastGuardMask){if(mode!=='off'&&lastGuardMask!==null)guardTransitions++;lastGuardMask=mask}
 if(auth()){
  verifyAt=null;verifyPath=null;
  pending=null;lastCounts=null;lastObservation='NONE';if(mode!=='off')gapMask|=mask;
  if(suspendedAt===null)suspendedAt=now;
  if(!started&&startupChecks<21)startupChecks++;
  if(now-suspendedAt>=SUSPEND_MS&&!expired){clearBuffer();expired=true}
  return false
 }
 // Initial login recovery requires two valid observations at least 250 ms apart
 // on the same route. Missing guards or login controls reset verification.
 if(!started&&loginWait){
  const path=location.pathname;
  if(verifyAt===null||verifyPath!==path){verifyAt=now;verifyPath=path;return false}
  if(now-verifyAt<250)return false;
  loginWait=false;verifyAt=null;verifyPath=null;
 }
 const resumed=suspendedAt!==null||!started,gap=suspendedAt===null?0:now-suspendedAt,wasExpired=expired;
 suspendedAt=null;expired=false;
 if(resumed){
  if(!started){origin=now;lastPage=page();pageAt=now;started=true;if(active()){add('mode');structure(true)}}
  else if(active()){if(!pages.includes(lastPage))lastPage=page();structure(true)}
  if(active()&&gapMask)add('recovery',{durationMs:gap,guardMask:gapMask,bufferCleared:wasExpired?1:0});gapMask=0;lastBeat=now;
 }
 return true
};
const setMode=m=>{if(locked||terminal||!modes.includes(m)||m===mode)return;mode=m;pending=null;lastCounts=null;lastObservation='NONE';lastBeat=performance.now();gapMask=0;rev++;try{localStorage.setItem(PREF,m)}catch{}if(reconcile()&&active()){lastPage=page();pageAt=performance.now();add('mode');structure(true)}paint()};
const buttons={};for(const m of modes)buttons[m]=button(m[0].toUpperCase()+m.slice(1),()=>setMode(m),group);
button('Recheck readiness',()=>{reconcile();paint()},group);
const snap=button('Snapshot',()=>{structure(true);paint()});
button('Clear',()=>{clearBuffer();feedback.textContent='Logs cleared';paint()});
const payload=()=>JSON.stringify({schemaVersion:4,scriptVersion:VERSION,mode,snapshotId:snapshotId(),events,droppedEvents:dropped});
const allowed=()=>{const valid=reconcile();if(!valid)paint();if(!canExport())return false;if(valid&&active())structure();return true};
const copy=button('Copy JSON',async()=>{if(!allowed())return;const data=payload();try{await navigator.clipboard.writeText(data);feedback.textContent='Copied '+JSON.parse(data).snapshotId}catch{feedback.textContent='Clipboard unavailable; use JSON or ZIP export'}});
copy.className='primary';
button('Export JSON',()=>{if(allowed())save(new Blob([payload()],{type:'application/json'}),'edsby-diagnostics-v4.json')});
// ZIP store method (no external dependencies, no compression). UTF-8 names and CRC32.
const crc32=a=>{let c=0xffffffff;for(const x of a){c^=x;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0)}return(c^0xffffffff)>>>0};
const zip=files=>{const enc=new TextEncoder(),parts=[],central=[];let offset=0,centralSize=0;const header=(n)=>{const a=new Uint8Array(n),v=new DataView(a.buffer);return{a,u16:(i,x)=>v.setUint16(i,x,true),u32:(i,x)=>v.setUint32(i,x,true)}};
for(const [name,text] of Object.entries(files)){const n=enc.encode(name),d=enc.encode(text),crc=crc32(d),l=header(30),c=header(46);l.u32(0,0x04034b50);l.u16(4,20);l.u16(6,0x800);l.u16(12,33);l.u32(14,crc);l.u32(18,d.length);l.u32(22,d.length);l.u16(26,n.length);c.u32(0,0x02014b50);c.u16(4,20);c.u16(6,20);c.u16(8,0x800);c.u16(14,33);c.u32(16,crc);c.u32(20,d.length);c.u32(24,d.length);c.u16(28,n.length);c.u32(42,offset);parts.push(l.a,n,d);central.push(c.a,n);offset+=30+n.length+d.length;centralSize+=46+n.length}
const end=header(22),n=Object.keys(files).length;end.u32(0,0x06054b50);end.u16(8,n);end.u16(10,n);end.u32(12,centralSize);end.u32(16,offset);return new Blob([...parts,...central,end.a],{type:'application/zip'})};
button('Export ZIP',()=>{if(!allowed())return;const data=payload();save(zip({'diagnostics.json':data,'summary.txt':recent(),'environment.json':JSON.stringify({scriptVersion:VERSION,snapshotId:snapshotId(),environment:'private-pilot',viewportWidth:int(innerWidth,10000),viewportHeight:int(innerHeight,10000)}),'schema.json':JSON.stringify(SCHEMA,null,2)}),'edsby-diagnostics-v4.zip')});
readinessActions(controls,()=>{reconcile();paint();return currentReadiness()},feedback);
const showActivity=show=>{activityPanel.hidden=!show;activityLauncher.setAttribute('aria-expanded',String(show));scrollBody.scrollTop=0};
launcher.addEventListener('click',e=>{if(!e.isTrusted)return;panel.hidden=!panel.hidden;launcher.setAttribute('aria-expanded',String(!panel.hidden));showActivity(panel.hidden)});
activityLauncher.addEventListener('click',e=>{if(!e.isTrusted)return;showActivity(activityPanel.hidden);if(!activityPanel.hidden){panel.hidden=true;launcher.setAttribute('aria-expanded','false')}});

document.addEventListener('visibilitychange',()=>{if(!reconcile()||!active()||mode!=='aggressive')return;structure();add('timing',{kind:document.hidden?'hidden':'visible',categoryAgeMs:performance.now()-pageAt})},{signal:listeners.signal});
window.addEventListener('popstate',()=>{if(reconcile())structure();paint()},{signal:listeners.signal});
// Structural counts only. No content, attribute values or resource URLs enter the buffer.
const olderSelector='button[aria-label="Show Older Posts"]';
const structuralSelector='img,a,button,[role="button"]';
const docsSelector=['pdf','doc','docx','xls','xlsx','ppt','pptx'].flatMap(x=>['a[href$=".'+x+'" i]','a[href*=".'+x+'?" i]','a[href*=".'+x+'#" i]']).concat('a[download]','button[aria-label="Download"]','a[aria-label="Download"]').join(',');
const countOutside=selector=>int(document.querySelectorAll(selector).length-host.querySelectorAll(selector).length,100000);
const counts=()=>({elements:countOutside(structuralSelector),imageElements:countOutside('img'),documentCandidates:countOutside(docsSelector),olderControl:document.querySelector(olderSelector)?1:0});
const observe=now=>{
 if(!active())return;
 const period=mode==='aggressive'?5000:30000;
 if(!lastBeat)lastBeat=now;
 if(now-lastBeat>=period){const interval=now-lastBeat;lastCounts=counts();add('heartbeat',{...lastCounts,intervalMs:interval,driftMs:drift});lastBeat=now}
 if(!pending||now-pending.lastCheck<500)return;
 if(pending.page!==page()){pending=null;return}
 const c=counts(),elapsed=now-pending.at,changed=c.elements!==pending.previous.elements||c.imageElements!==pending.previous.imageElements||c.documentCandidates!==pending.previous.documentCandidates;
 if(changed){pending.lastChange=now;pending.changed=true}
 pending.previous=c;pending.lastCheck=now;lastCounts=c;
 if(elapsed>=10000||(elapsed>=1500&&pending.changed&&now-pending.lastChange>=1000)){
  const result=elapsed>=10000?(pending.changed?'timeout':'unchanged'):'settled';
  add('growth',{elapsedMs:elapsed,before:pending.before.elements,after:c.elements,imageBefore:pending.before.imageElements,imageAfter:c.imageElements,result});lastObservation='OLDER_'+result.toUpperCase();pending=null;
 }
};
document.addEventListener('click',e=>{
 if(!e.isTrusted||!active()||!(e.target instanceof Element)||host.contains(e.target))return;
 if(e.target.closest(olderSelector)){const now=performance.now();if(pending)return;const c=counts();lastCounts=c;pending={at:now,lastCheck:now,lastChange:now,changed:false,before:c,previous:c,page:page()};lastObservation='OLDER_PENDING';add('action',{code:'older-posts'});return}
 const a=e.target.closest('a[href]');if(!a)return;
 try{const u=new URL(a.getAttribute('href'),location.origin);if(u.origin===location.origin&&pages.includes(routeCategory(u.pathname))){pending=null;add('action',{code:'native-navigation'});lastObservation='NAV'}}catch{}
},{capture:true,signal:listeners.signal});

// User-selected local activity capture and explicit JSON import.
// No provider requests, persistent activity storage, or automatic media loading.
{
 const MAX_RECORDS=1000,MAX_BYTES=2097152;
 const exact=(x,keys)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
 const str=(x,max,min=0)=>{if(typeof x!=='string'||x.length<min||x.length>max)throw Error('invalid field');return x};
 const date=(x,nullable=false)=>{
  if(x===null&&nullable)return null;
  const m=typeof x==='string'&&x.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/);
  if(!m||+m[2]<1||+m[2]>12||+m[3]<1||+m[3]>new Date(Date.UTC(+m[1],+m[2],0)).getUTCDate()||+m[4]>23||+m[5]>59||+m[6]>59||!Number.isFinite(Date.parse(x)))throw Error('invalid date');
  return new Date(x).toISOString()
 };
 const link=(x,child=false)=>{if(x===null)return null;str(x,2048,1);const u=new URL(x);if(u.protocol!=='https:'||u.username||u.password||(child&&(u.origin!==location.origin||routeCategory(u.pathname)!=='child-activity'||u.search||u.hash)))throw Error('invalid reference');return u.href};
 const childUnion=xs=>{const m=new Map();for(const x of xs){const p=m.get(x.id);if(p&&(p.label!==x.label||(p.sourceUrl&&x.sourceUrl&&p.sourceUrl!==x.sourceUrl)))throw Error('conflicting child identity');m.set(x.id,p?{...p,sourceUrl:p.sourceUrl||x.sourceUrl}:x)}if(m.size>10)throw Error('child limit');return [...m.values()].sort((a,b)=>a.id.localeCompare(b.id))};
 const parseRecord=x=>{
  if(!exact(x,['id','childRefs','publishedAt','capturedAt','author','category','text','references','reviewedAt','revision']))throw Error('invalid record');
  if(!Array.isArray(x.childRefs)||!x.childRefs.length||x.childRefs.length>10||!Array.isArray(x.references)||x.references.length>20||!Number.isInteger(x.revision)||x.revision<1||x.revision>1000000)throw Error('invalid record bounds');
  const childRefs=childUnion(x.childRefs.map(c=>{if(!exact(c,['id','label','sourceUrl']))throw Error('invalid child');return {id:str(c.id,128,1),label:str(c.label,160,1),sourceUrl:link(c.sourceUrl,true)}}));
  const refs=x.references.map(a=>{if(!exact(a,['kind','label','url'])||!['photo','document','form','report','other'].includes(a.kind))throw Error('invalid attachment');return {kind:a.kind,label:str(a.label,160,1),url:link(a.url)}});
  const references=[...new Map(refs.map(a=>[JSON.stringify(a),a])).entries()].sort((a,b)=>a[0].localeCompare(b[0])).map(a=>a[1]);
  return {id:str(x.id,128,1),childRefs,publishedAt:date(x.publishedAt,true),capturedAt:date(x.capturedAt),author:str(x.author,160),category:str(x.category,80,1),text:str(x.text,16000),references,reviewedAt:date(x.reviewedAt,true),revision:x.revision};
 };
 const content=x=>JSON.stringify([x.publishedAt,x.author,x.category,x.text,x.references]);
 const merge=(map,incoming)=>{
  const next=new Map(map);
  for(const x of incoming){
   const p=next.get(x.id);if(!p){next.set(x.id,x);continue}
   if(p.publishedAt&&x.publishedAt&&p.publishedAt!==x.publishedAt)throw Error('conflicting post identity');
   const childRefs=childUnion([...p.childRefs,...x.childRefs]),changed=content(p)!==content(x);
   if(changed&&p.capturedAt===x.capturedAt)throw Error('ambiguous revision');
   const latest=x.capturedAt>p.capturedAt?x:p;
   const reviewedAt=changed&&latest===x?null:p.reviewedAt; // Existing local review decisions survive duplicate imports.
   next.set(x.id,{...latest,childRefs,reviewedAt,revision:Math.max(p.revision,x.revision,changed&&latest===x?p.revision+1:1)});
  }
  if(next.size>MAX_RECORDS||[...next.values()].some(x=>x.revision>1000000))throw Error('record limit');
  childUnion([...next.values()].flatMap(x=>x.childRefs));
  return next;
 };
 let records=new Map(),firstImport=null,epoch=0,renderLimit=30,wasSafe=false;
 let nativeClear=()=>{},nativeSync=()=>{};
 const safe=()=>started&&!locked&&!terminal&&!auth()&&suspendedAt===null;
 const wrap=el('section','',activityPanel);wrap.setAttribute('data-activity-reader','1');
 el('h2','Recent activity',wrap);
 el('p','Selected native activity and local JSON. Text only; manual navigation.',wrap);
 const notice=el('p','',wrap);notice.setAttribute('role','status');notice.setAttribute('aria-label','Activity status');
 const nativePanel=el('details','',wrap);nativePanel.setAttribute('data-activity-native','1');el('summary','Capture loaded activity',nativePanel);
 const advanced=el('details','',wrap);advanced.setAttribute('data-activity-advanced','1');el('summary','Filters and native navigation',advanced);
 const nav=el('div','',advanced);
 const focusNative=n=>{if(!safe())return;if(n&&!host.contains(n)){showActivity(false);n.scrollIntoView({block:'center'});n.focus()}else notice.textContent='Native control unavailable'};
 const homeLink=button('Find native home',()=>focusNative(document.querySelector('a[href^="/p/BaseParent/"],a[href^="https://publicboard.edsby.com/p/BaseParent/"],.xds-MasterMobileControls-tabBar .MasterMobileControls-home[role="navigation"][aria-label="Home"]')),nav);
 const childLink=button('Find child activity',()=>{if(page()==='home'&&navPresent('BaseParentChild'))focusNative(document.querySelector('a[href^="/p/BaseParentChild/"],a[href^="https://publicboard.edsby.com/p/BaseParentChild/"]'))},nav);
 const older=button('Find older posts',()=>{if(page()==='child-activity')focusNative(document.querySelector(olderSelector))},nav);
 const fields=el('section','',advanced);fields.className='activity-fields';
 const selectField=(label,opts)=>{const l=el('label',label,fields),n=el('select','',l);n.setAttribute('aria-label',label);for(const [v,name] of opts){const o=el('option',name,n);o.value=v}return n};
 const children=selectField('Child',[['','All children']]),categories=selectField('Category',[['','All categories']]),state=selectField('Review status',[['','All posts'],['new','New / unreviewed'],['reviewed','Reviewed']]);
 const inputField=(label,type)=>{const l=el('label',label,fields),n=el('input','',l);n.type=type;n.setAttribute('aria-label',label);return n};
 const search=inputField('Search posts','search');search.maxLength=160;
 const from=inputField('From date','date'),to=inputField('To date','date');
 const expiry=selectField('Memory expiry',[['1','1 hour'],['8','8 hours'],['24','24 hours']]);expiry.value='24';
 const operations=el('div','',wrap),file=el('input','',operations);
 file.type='file';file.accept='.json,application/json';file.hidden=true;file.setAttribute('aria-label','Import activity JSON file');
 const importButton=button('Import JSON',()=>{if(safe())file.click()},operations);
 const exchange=()=>JSON.stringify({schemaVersion:1,kind:'edsby-activity',exportedAt:new Date().toISOString(),records:[...records.values()].sort((a,b)=>a.id.localeCompare(b.id))});
 const exportButton=button('Export activity JSON',()=>{if(safe()&&records.size)save(new Blob([exchange()],{type:'application/json'}),'edsby-activity-v1.json')},operations);
 const clearButton=button('Purge activity',()=>{activityClear();notice.textContent='Local activity cleared'},operations);
 const list=el('section','',wrap);list.setAttribute('aria-label','Activity posts');
 const more=button('Show more',()=>{renderLimit+=30;render()},wrap);
 const options=(select,values,label)=>{const before=select.value;select.replaceChildren();for(const [v,name] of [['',label],...values]){const o=el('option',name,select);o.value=v}select.value=[...select.options].some(o=>o.value===before)?before:''};
 const openRef=url=>{if(safe()&&url)window.open(url,'_blank','noopener,noreferrer')};
 const updateControls=ok=>{importButton.disabled=!ok;file.disabled=!ok;exportButton.disabled=!ok||!records.size;clearButton.disabled=!records.size;homeLink.disabled=!ok;childLink.disabled=!ok||page()!=='home'||!navPresent('BaseParentChild');older.disabled=!ok||page()!=='child-activity'||!document.querySelector(olderSelector)};
 const render=()=>{
  const ok=safe(),all=[...records.values()];updateControls(ok);list.replaceChildren();more.hidden=true;
  const cm=new Map();for(const x of all)for(const c of x.childRefs)cm.set(c.id,c.label);
  options(children,[...cm].sort((a,b)=>a[1].localeCompare(b[1])),'All children');
  options(categories,[...new Set(all.map(x=>x.category))].sort().map(c=>[c,c]),'All categories');
  if(!ok){notice.textContent='Context unavailable; activity cleared';return}
  const q=search.value.trim().toLowerCase(),lower=from.value,upper=to.value;
  const found=all.filter(x=>(!children.value||x.childRefs.some(c=>c.id===children.value))&&(!categories.value||x.category===categories.value)&&(!state.value||(state.value==='reviewed'?x.reviewedAt:!x.reviewedAt))&&(!q||[x.text,x.author,x.category].some(v=>v.toLowerCase().includes(q)))&&(!lower||x.publishedAt&&x.publishedAt.slice(0,10)>=lower)&&(!upper||x.publishedAt&&x.publishedAt.slice(0,10)<=upper)).sort((a,b)=>(b.publishedAt||'').localeCompare(a.publishedAt||'')||b.capturedAt.localeCompare(a.capturedAt)||a.id.localeCompare(b.id));
  notice.textContent=all.length?found.length+' of '+all.length+' posts; '+all.filter(x=>!x.reviewedAt).length+' unreviewed; memory only':'Import a local activity JSON file or capture selected loaded posts.';
  for(const x of found.slice(0,renderLimit)){
   const card=el('details','',list);card.setAttribute('data-activity-post','1');
   const sum=el('summary','',card);el('strong',x.text.trim().split(/\s+/).slice(0,12).join(' ').slice(0,160)||x.category,sum);
   el('p',(x.publishedAt?x.publishedAt.slice(0,10):'Date unknown')+' • '+x.childRefs.map(c=>c.label).join(', ')+' • '+(x.reviewedAt?'Reviewed':'New'),sum);
   el('p',x.author+' • '+x.category,card);const body=el('p',x.text,card);body.style.whiteSpace='pre-wrap';
   const actions=el('div','',card);button(x.reviewedAt?'Mark unread':'Mark reviewed',()=>{if(!safe()||!records.has(x.id))return;records.set(x.id,{...records.get(x.id),reviewedAt:x.reviewedAt?null:new Date().toISOString()});render()},actions);
   for(const c of x.childRefs)if(c.sourceUrl)button('Open '+c.label+' activity',()=>openRef(c.sourceUrl),actions);
   for(const a of x.references){if(a.url)button('Open '+a.kind+': '+a.label,()=>openRef(a.url),actions);else el('p',a.kind+': '+a.label+' (unresolved)',card)}
  }
  more.hidden=found.length<=renderLimit;
 };
 activityClear=()=>{epoch++;nativeClear();records.clear();firstImport=null;renderLimit=30;search.value='';from.value='';to.value='';state.value='';children.value='';categories.value='';file.value='';render()};
 activitySync=()=>{const ok=safe(),expiredNow=firstImport!==null&&Date.now()-firstImport>=Number(expiry.value)*3600000;if((!ok&&(records.size||wasSafe))||expiredNow){activityClear();if(expiredNow)notice.textContent='Activity expired and cleared'}else if(ok!==wasSafe)render();updateControls(ok);nativeSync(ok);wasSafe=ok};
 for(const n of [children,categories,state,from,to,expiry,search])n.addEventListener(n===search?'input':'change',()=>{renderLimit=30;activitySync();render()});
 const acceptRecords=incoming=>{
  if(!safe()||!Array.isArray(incoming)||incoming.length>MAX_RECORDS)throw Error('activity unavailable');
  const next=merge(records,incoming.map(parseRecord));
  if(new TextEncoder().encode(JSON.stringify([...next.values()])).length>MAX_BYTES-1024)throw Error('memory limit');
  records=next;if(records.size&&firstImport===null)firstImport=Date.now();renderLimit=30;render();
 };
 file.addEventListener('change',async e=>{
  if(!e.isTrusted||!safe()){file.value='';return}
  const picked=file.files?.[0],generation=epoch;file.value='';if(!picked)return;
  try{
   if(picked.size>MAX_BYTES)throw Error('file limit');
   const raw=JSON.parse(await picked.text());if(epoch!==generation||!safe())return;
   if(!exact(raw,['schemaVersion','kind','exportedAt','records'])||raw.schemaVersion!==1||raw.kind!=='edsby-activity'||!Array.isArray(raw.records)||raw.records.length>MAX_RECORDS)throw Error('invalid exchange');
   date(raw.exportedAt);acceptRecords(raw.records);
  }catch{if(epoch===generation&&safe())notice.textContent='Import rejected: incompatible, conflicting or oversized JSON. Existing activity unchanged'}
 });
 // BEGIN EMBEDDED NATIVE ADAPTER
// Native adapter source; embedded byte-for-byte in the standalone userscript.
// Invocation requires explicit trusted preview/capture actions and a verified feed context.
const createNativeAdapter=({doc,context,normalizeDate,existing,accept})=>{
 const ROOT='.xds-FeedItemComponent-component.xds-feeds-feedItem-threadRoot.ParentStudentActivity-body-messages-item';
 const BODY='.xds-FeedItemComponent-contents .feedItemBody .InspectMarkdownField-mdbody';
 const DATE='.FeedItemComponent-itembody-content-header-details-date[datetime]';
 const EXCLUDE='script,style,noscript,template,button,input,select,textarea,form,[role="button"],[role="menu"],[role="menuitem"],[hidden],[aria-hidden="true"],[inert],.FeedItemContent-fileWrapper,.xds-attachmentList-file,.xds-feedItemThreader,.FeedItemComponent-postfooter,.xds-feeds-feedItem';
 const LIMIT_ROOTS=100,LIMIT_SELECTED=20,LIMIT_TEXT=16000,LIMIT_NODES=10000;
 const fail=()=>{throw Error('Native selection unavailable or ambiguous')};
 let pending=null;
 const validId=s=>typeof s==='string'&&/^[1-9][0-9]{0,19}$/.test(s);
 const contextNow=()=>{
  const c=context();if(!c||!c.child||typeof c.child.id!=='string'||!c.child.id||typeof c.child.label!=='string'||!c.child.label||typeof c.child.sourceUrl!=='string')return fail();
  const u=new URL(c.child.sourceUrl);
  if(u.origin!==doc.location.origin||u.pathname!==doc.location.pathname||u.search||u.hash||!/^\/p\/BaseParentChild\/[0-9]+\/?$/.test(u.pathname))return fail();
  if(!c.feed?.isConnected||!visible(c.feed))return fail();
  return {epoch:c.epoch,feed:c.feed,child:{id:c.child.id,label:c.child.label,sourceUrl:u.href}};
 };
 const visible=n=>{
  if(!n?.isConnected)return false;
  for(let p=n;p;p=p.parentElement){
   if(p.hidden||p.hasAttribute('inert')||p.getAttribute('aria-hidden')==='true')return false;
   const cs=doc.defaultView.getComputedStyle(p);
   if(cs.display==='none'||cs.visibility==='hidden'||cs.visibility==='collapse'||cs.opacity==='0'||cs.contentVisibility==='hidden')return false;
  }
  return true;
 };
 const owned=(root,selector)=>Array.from(root.querySelectorAll(selector)).filter(n=>n.closest(ROOT)===root&&n.closest('.xds-feeds-feedItem')===root);
 const metadata=root=>{
  if(!visible(root)||!root.getClientRects().length||root.parentElement?.closest(ROOT))return null;
  const nid=root.getAttribute('data-nid'),thread=root.getAttribute('data-thread');
  if(!validId(nid)||!validId(thread))return null;
  const dates=[...(root.hasAttribute('datetime')?[root.getAttribute('datetime')]:[]),...owned(root,DATE).filter(visible).map(n=>n.getAttribute('datetime'))];
  if(!dates.length||dates.length>2)return null;
  let canonical;try{canonical=dates.map(x=>normalizeDate(x))}catch{return null}
  if(new Set(canonical).size!==1)return null;
  const bodies=owned(root,BODY).filter(n=>visible(n)&&n.getClientRects().length);
  if(bodies.length!==1)return null;
  return {root,body:bodies[0],nid,thread,id:'native:'+nid+':'+thread,publishedAt:canonical[0]};
 };
 const same=(a,b)=>a.feed===b.feed&&a.epoch===b.epoch&&JSON.stringify(a.child)===JSON.stringify(b.child);
 const scan=ctx=>{
  const roots=Array.from(ctx.feed.querySelectorAll(ROOT)).filter(n=>!n.parentElement?.closest(ROOT));
  if(roots.length>LIMIT_ROOTS)return fail();
  const nids=new Map(),threads=new Map(),pairs=new Set();
  const seen=(nid,thread)=>{
   if((nids.has(nid)&&nids.get(nid)!==thread)||(threads.has(thread)&&threads.get(thread)!==nid))return fail();
   nids.set(nid,thread);threads.set(thread,nid);
  };
  for(const x of existing()){
   if(!x.id.startsWith('native:'))continue;
   const m=x.id.match(/^native:([1-9][0-9]{0,19}):([1-9][0-9]{0,19})$/);
   if(!m)return fail();seen(m[1],m[2]);
  }
  // Check identity conflicts even when another required field is missing.
  for(const root of roots){
   if(!visible(root))continue;
   const nid=root.getAttribute('data-nid'),thread=root.getAttribute('data-thread');
   if(!validId(nid)||!validId(thread))continue;
   seen(nid,thread);const pair=nid+':'+thread;if(pairs.has(pair))return fail();pairs.add(pair);
  }
  const entries=roots.map((root,i)=>{const m=metadata(root);return m?{...m,ordinal:i+1}:null}).filter(Boolean);
  return {entries,skipped:roots.length-entries.length};
 };
 const textOf=body=>{
  let out='',count=0;const blocks=new Set(['P','DIV','LI','UL','OL','BLOCKQUOTE','PRE','H1','H2','H3','H4','H5','H6','TR','TD']);
  const append=s=>{out+=s;if(out.length>LIMIT_TEXT*2)return fail()};
  const walk=(n,depth)=>{
   if(++count>LIMIT_NODES||depth>64)return fail();
   if(n.nodeType===3){append(n.nodeValue||'');return}
   if(n.nodeType!==1||!visible(n)||(n!==body&&n.matches(EXCLUDE)))return;
   if(n.tagName==='BR'){append('\n');return}
   if(blocks.has(n.tagName)&&n!==body)append('\n');
   for(const child of n.childNodes)walk(child,depth+1);
   if(blocks.has(n.tagName)&&n!==body)append('\n');
  };
  walk(body,0);
  const text=out.replace(/\r\n?/g,'\n').replace(/[ \t\f\v]+/g,' ').replace(/ *\n */g,'\n').replace(/\n{3,}/g,'\n\n').trim();
  if(!text||text.length>LIMIT_TEXT)return fail();
  return text;
 };
 const clear=()=>{pending=null};
 const preview=()=>{
  clear();const ctx=contextNow(),found=scan(ctx);
  pending={ctx,entries:found.entries};
  return {posts:found.entries.map((x,index)=>({index,ordinal:x.ordinal,publishedAt:x.publishedAt})),skipped:found.skipped};
 };
 const capture=indices=>{
  const prior=pending;clear();
  if(!prior||!Array.isArray(indices)||!indices.length||indices.length>LIMIT_SELECTED||new Set(indices).size!==indices.length||indices.some(i=>!Number.isInteger(i)||i<0||i>=prior.entries.length))return fail();
  const ctx=contextNow();
  if(!same(ctx,prior.ctx))return fail();
  const now=scan(ctx).entries,byRoot=new Map(now.map(x=>[x.root,x])),capturedAt=new Date().toISOString();
  const selected=indices.map(i=>{
   const old=prior.entries[i],current=byRoot.get(old.root);
   if(!current||current.id!==old.id||current.body!==old.body||current.publishedAt!==old.publishedAt)return fail();
   return {id:current.id,childRefs:[ctx.child],publishedAt:current.publishedAt,capturedAt,author:'',category:'Activity',text:textOf(current.body),references:[],reviewedAt:null,revision:1};
  });
  if(!same(contextNow(),ctx))return fail();
  accept(selected);return selected.length;
 };
 const locate=index=>{
  if(!pending||!Number.isInteger(index)||index<0||index>=pending.entries.length)return fail();
  const ctx=contextNow();if(!same(ctx,pending.ctx))return fail();
  const old=pending.entries[index],current=metadata(old.root);
  if(!ctx.feed.contains(old.root)||!current||current.id!==old.id||current.body!==old.body||current.publishedAt!==old.publishedAt)return fail();
  return current.root;
 };
 return Object.freeze({preview,capture,clear,locate});
};
 // END EMBEDDED NATIVE ADAPTER
 // Native UI: no automatic post inspection, navigation, or capture.
 const NATIVE_ROOT='.xds-FeedItemComponent-component.xds-feeds-feedItem-threadRoot.ParentStudentActivity-body-messages-item';
 const displayed=n=>{if(!n?.isConnected||!n.getClientRects().length)return false;for(let p=n;p;p=p.parentElement){const css=getComputedStyle(p);if(p.hidden||p.hasAttribute('inert')||p.getAttribute('aria-hidden')==='true'||css.display==='none'||css.visibility==='hidden'||css.visibility==='collapse'||css.opacity==='0')return false}return true};
 const childFeed=()=>{
  if(!safe()||page()!=='child-activity'||!document.body.classList.contains('body-BaseParentChild'))return null;
  const m=location.pathname.match(/^\/p\/BaseParentChild\/([1-9][0-9]{0,19})\/?$/);if(!m)return null;
  const pages=[...document.querySelectorAll('.xdl-root.BaseChild.BaseParentChild')].filter(displayed);if(pages.length!==1)return null;
  const feeds=[...pages[0].querySelectorAll('.ParentStudentActivity .ParentStudentActivity-body-messages')].filter(displayed);if(feeds.length!==1)return null;
  return {id:'native-child:'+m[1],path:location.pathname,feed:feeds[0],root:pages[0]};
 };
 // Native initials are a display label only; the route remains the identity key.
 const validInitials=value=>typeof value==='string'&&/^\p{L}{1,6}$/u.test(value);
 const selectedInitials=f=>{
  const rows=[...f.root.querySelectorAll('.BaseParentChildSelector .BaseParentChildSelector-child-selected')].filter(displayed);
  if(rows.length>1)throw Error('ambiguous child selection');
  if(!rows.length)return {row:null,label:null};
  const row=rows[0],badges=[...row.querySelectorAll('.IconAndContentBox-icon > .IconAndContentBox-icon-initials.profpic-initials')].filter(n=>{
   // The native visual badge is aria-hidden by design; check visual visibility, not accessibility exposure.
   if(!n.getClientRects().length)return false;
   for(let p=n;p&&p!==row;p=p.parentElement){const css=getComputedStyle(p);if(p.hidden||p.hasAttribute('inert')||css.display==='none'||css.visibility==='hidden'||css.visibility==='collapse'||css.opacity==='0'||css.contentVisibility==='hidden')return false}
   return true;
  });
  if(badges.length>1)throw Error('ambiguous initials');
  if(!badges.length)return {row,label:null};
  const label=badges[0].innerText.trim();if(!validInitials(label))throw Error('invalid native initials');
  return {row,label};
 };
 let bound=null,priorFeed=null,lastPath=location.pathname;
 const instruction=el('p','Uses dashboard initials for the selected child. If unavailable, enter the displayed initials. Choose posts by feed order and date; use Locate to check.',nativePanel);
 const childLabelWrap=el('label','Child initials',nativePanel),childLabel=el('input','',childLabelWrap);childLabel.type='text';childLabel.maxLength=6;childLabel.autocomplete='off';childLabel.setAttribute('aria-label','Child initials');childLabel.placeholder='Dashboard initials';
 const nativeStatus=el('p','',nativePanel);nativeStatus.setAttribute('aria-label','Native capture status');nativeStatus.setAttribute('role','status');
 const choices=el('div','',nativePanel);choices.className='native-choices';
 const nativeActions=el('div','',nativePanel);
 const context=()=>{
  const f=childFeed(),label=childLabel.value.trim();
  if(!bound||!f||f.feed!==bound.feed||f.path!==bound.path||f.id!==bound.id||!validInitials(label)||label!==bound.label)return null;
  try{const native=selectedInitials(f);if(native.row!==bound.row||native.label!==bound.nativeLabel)return null}catch{return null}
  return {epoch,feed:f.feed,child:{id:f.id,label,sourceUrl:location.origin+f.path}};
 };
 const nativeAdapter=createNativeAdapter({doc:document,context,normalizeDate:date,existing:()=>[...records.values()],accept:acceptRecords});
 const resetSelection=()=>{nativeAdapter.clear();bound=null;choices.replaceChildren();captureButton.disabled=true};
 const previewButton=button('Preview loaded posts',()=>{
  resetSelection();
  try{
   const f=childFeed();if(!f)throw Error('context');
   if(priorFeed&&priorFeed.path!==f.path&&priorFeed.feed===f.feed&&(!priorFeed.roots.length||priorFeed.roots.some(n=>f.feed.contains(n))))throw Error('stale feed');
   const roots=[...f.feed.querySelectorAll(NATIVE_ROOT)].filter(n=>!n.parentElement?.closest(NATIVE_ROOT));if(roots.length>100)throw Error('root limit');
   const native=selectedInitials(f);
   if(priorFeed&&priorFeed.path!==f.path&&native.row&&native.row===priorFeed.row)throw Error('stale selected child');
   const known=[...records.values()].flatMap(x=>x.childRefs).find(x=>x.id===f.id);
   const label=native.label||childLabel.value.trim()||(validInitials(known?.label)?known.label:'');
   if(!validInitials(label))throw Error('initials required');
   if(known&&(known.label!==label||known.sourceUrl!==location.origin+f.path)){resetSelection();nativeStatus.textContent='Preview rejected: existing child label conflicts; retained records unchanged';return}
   childLabel.value=label;
   bound={...f,label,row:native.row,nativeLabel:native.label};priorFeed={path:f.path,feed:f.feed,roots,row:native.row};const p=nativeAdapter.preview();
   for(const item of p.posts){
    const row=el('div','',choices);row.className='native-choice';
    const l=el('label','Post '+item.ordinal+' · '+item.publishedAt.slice(0,16).replace('T',' ')+' UTC',row);
    const check=el('input','',l);check.type='checkbox';check.value=String(item.index);check.setAttribute('aria-label','Select post '+(item.index+1));
    check.addEventListener('change',e=>{if(!e.isTrusted)return;const checked=choices.querySelectorAll('input:checked');if(checked.length>20){check.checked=false;nativeStatus.textContent='Select at most 20 posts'}captureButton.disabled=!choices.querySelector('input:checked')});
    button('Locate post '+item.ordinal,()=>{try{const n=nativeAdapter.locate(item.index);showActivity(false);n.scrollIntoView({block:'center'});n.setAttribute('tabindex','-1');n.focus({preventScroll:true})}catch{resetSelection();nativeStatus.textContent='Preview again: native feed changed'}},row);
   }
   nativeStatus.textContent='Eligible '+p.posts.length+'; skipped '+p.skipped;
  }catch{resetSelection();nativeStatus.textContent='Preview rejected: check dashboard initials, feed readiness or selection limits'}
 },nativeActions);
 const captureButton=button('Capture selected',()=>{
  try{const indices=[...choices.querySelectorAll('input:checked')].map(n=>Number(n.value));const n=nativeAdapter.capture(indices);resetSelection();nativeStatus.textContent='Captured '+n}
  catch{resetSelection();nativeStatus.textContent='Capture rejected: preview again; existing activity unchanged'}
 },nativeActions);captureButton.disabled=true;
 button('Cancel selection',()=>{resetSelection();nativeStatus.textContent='Selection cleared'},nativeActions);
 childLabel.addEventListener('input',()=>{resetSelection();nativeStatus.textContent='Confirm initials, then preview'});
 nativeClear=()=>{resetSelection();childLabel.value='';priorFeed=null;nativeStatus.textContent='Capture selection cleared';nativePanel.open=false};
 nativeSync=ok=>{
  const path=location.pathname;
  if(path!==lastPath){lastPath=path;resetSelection();childLabel.value='';nativePanel.open=false;nativeStatus.textContent='Native page changed; preview again'}
  const usable=ok&&page()==='child-activity';previewButton.disabled=!usable;childLabel.disabled=!usable;nativePanel.hidden=!usable;
  if(!usable||bound&&!context()){resetSelection();if(!usable)childLabel.value=''}
 };

 const styles=el('style','',wrap);
 styles.textContent='[data-activity-reader] .activity-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:8px 0}[data-activity-reader] label{display:grid;gap:2px;font-size:12px;min-width:0}[data-activity-reader] input,[data-activity-reader] select{box-sizing:border-box;width:100%;min-width:0;min-height:40px;padding:5px;border:1px solid #777680;border-radius:8px;background:transparent;color:inherit;font:inherit}[data-activity-reader] details{border:1px solid #777680;border-radius:12px;margin:8px 0;padding:10px;overflow-wrap:anywhere}[data-activity-reader] summary{cursor:pointer;min-height:44px}[data-activity-advanced]>summary{font-weight:600;display:list-item;padding:7px 0;min-height:32px}[data-activity-reader] summary p{font-size:12px}[data-activity-native] .native-choices{display:grid;gap:4px;max-height:260px;overflow:auto}[data-activity-native] .native-choice{display:flex;align-items:center;justify-content:space-between;gap:6px;border-bottom:1px solid #777680}[data-activity-native] .native-choice label{display:flex;align-items:center;flex:1;gap:6px}[data-activity-native] input[type=checkbox]{width:24px;min-width:24px;min-height:32px;accent-color:#465d92}[data-activity-reader] button{overflow-wrap:anywhere;max-width:100%}[data-activity-reader] input:focus-visible,[data-activity-reader] select:focus-visible,[data-activity-reader] summary:focus-visible{outline:3px solid #6680b5;outline-offset:2px}@media(min-width:760px){[data-labs-diagnostics]{width:min(460px,calc(100vw - 24px))}}';
 render();
}

window.addEventListener('pagehide',()=>lock(true),{once:true});
document.body.append(host);reconcile();paint();
heartbeat=setInterval(()=>{if(locked)return;if(!host.isConnected&&document.body?.isConnected)document.body.append(host);if(terminal){paintReadiness();return}const now=performance.now();const interval=expired?1000:mode==='normal'?900:250;if(now-lastPoll>=interval){drift=lastPoll?int(now-lastPoll-interval):0;lastPoll=now;if(reconcile()){structure();observe(now)}paint()}},250);
})();
