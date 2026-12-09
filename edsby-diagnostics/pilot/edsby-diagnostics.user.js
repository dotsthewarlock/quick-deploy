// ==UserScript==
// @name         Edsby Diagnostic Companion (Private pilot)
// @namespace    labs.private.edsby-diagnostics
// @version      0.1.4.3
// @description  Personal-use route timing and bounded readiness diagnostics; explicit session opt-in.
// @match        https://publicboard.edsby.com/*
// @noframes
// @grant        none
// @run-at       document-idle
// ==/UserScript==
(() => {
'use strict';
const VERSION='0.1.4.3', LIMIT=5000, BYTES=2097152, PREF='labs.edsby.pilot.mode';
if(window.top!==window.self||location.origin!=='https://publicboard.edsby.com')return;
const pages=['home','child-activity','place'],modes=['aggressive','normal','off'];
const routeCategory=path=>{
 if(/^\/p\/BasePublic\/?$/.test(path))return 'auth';
 if(/^\/p\/BaseParent\/[0-9]+\/?$/.test(path))return 'home';
 if(/^\/p\/BaseParentChild\/[0-9]+\/?$/.test(path))return 'child-activity';
 if(/^\/p\/Place\/[0-9]+\/?$/.test(path))return 'place';
 return 'unknown';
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
const guards=()=>({body:document.body?.isConnected?'OK':'NO',route:({home:'HOME','child-activity':'CHILD',place:'PLACE',auth:'AUTH',unknown:'UNK'})[page()],login:loginPresent()?'YES':'NO',profile:profileOK()?'OK':'NO',messages:messagesOK()?'OK':'NO',parent:page()==='home'?'NA':navPresent('BaseParent')?'OK':'NO'});
// Preserve the accepted predicates; expose only fixed categorical results.
const auth=()=>!document.body?.isConnected||!pages.includes(page())||loginPresent()||!profileOK()||!messagesOK()||(page()!=='home'&&!navPresent('BaseParent'));
if(document.querySelector('[data-labs-diagnostics]'))return;
const SCHEMA={"$schema":"https://json-schema.org/draft/2020-12/schema","type":"object","additionalProperties":false,"required":["schemaVersion","scriptVersion","events","droppedEvents","mode","snapshotId"],"properties":{"schemaVersion":{"const":2},"scriptVersion":{"const":"0.1.4.3"},"droppedEvents":{"type":"integer","minimum":0},"events":{"type":"array","maxItems":5000,"items":{"type":"object","additionalProperties":false,"required":["seq","elapsedMs","type","page","metrics"],"properties":{"seq":{"type":"integer","minimum":1},"elapsedMs":{"type":"integer","minimum":0},"type":{"enum":["mode","transition","timing","error"]},"page":{"enum":["home","child-activity","place"]},"metrics":{"type":"object"}},"allOf":[{"if":{"properties":{"type":{"const":"transition"}}},"then":{"properties":{"metrics":{"type":"object","properties":{"from":{"enum":["home","child-activity","place"]}},"required":["from"],"additionalProperties":false}}}},{"if":{"properties":{"type":{"const":"error"}}},"then":{"properties":{"metrics":{"type":"object","properties":{"code":{"const":"timing-failure"}},"required":["code"],"additionalProperties":false}}}},{"if":{"properties":{"type":{"const":"mode"}}},"then":{"properties":{"metrics":{"type":"object","properties":{"mode":{"enum":["aggressive","normal","off"]}},"required":["mode"],"additionalProperties":false}}}},{"if":{"properties":{"type":{"const":"timing"}}},"then":{"properties":{"metrics":{"type":"object","properties":{"kind":{"enum":["sample","visible","hidden"]},"categoryAgeMs":{"type":"integer","minimum":0,"maximum":1000000}},"required":["kind","categoryAgeMs"],"additionalProperties":false}}}}]}},"mode":{"enum":["aggressive","normal","off"]},"snapshotId":{"type":"string","pattern":"^snapshot-[0-9]+$"}}};
const int=(v,max=1000000)=>Math.max(0,Math.min(max,Math.floor(Number.isFinite(v)?v:0)));

const host=document.createElement('aside');host.setAttribute('data-labs-diagnostics','1');
const css=document.createElement('style');css.textContent='[data-labs-diagnostics]{position:fixed;bottom:12px;right:12px;width:min(380px,calc(100vw - 24px));max-height:80vh;overflow:auto;z-index:2147483640;box-sizing:border-box;padding:12px;border:1px solid #777680;border-radius:20px;background:#faf8ff;color:#1b1b21;font:14px/1.4 system-ui;box-shadow:0 3px 12px #0003;color-scheme:light dark}[data-labs-diagnostics] *{box-sizing:border-box}[data-labs-diagnostics] h2{font:600 17px/1.3 system-ui;margin:0}[data-labs-diagnostics] p{margin:6px 0}[data-labs-diagnostics] div{display:flex;gap:6px;flex-wrap:wrap}[data-labs-diagnostics] button{min-height:48px;border:1px solid #465d92;border-radius:100px;padding:6px 12px;color:#30477d;background:transparent;font:inherit;cursor:pointer}[data-labs-diagnostics] button[aria-pressed=true],[data-labs-diagnostics] button.primary{background:#465d92;color:white}[data-labs-diagnostics] button:focus-visible,[data-labs-diagnostics] pre:focus-visible{outline:3px solid #465d92;outline-offset:2px}[data-labs-diagnostics] button:disabled{opacity:.55;cursor:default}[data-labs-diagnostics] pre{height:80px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;margin:8px 0;padding:6px;background:#eeedf5;color:#1b1b21;border-radius:8px;font:11px/1.3 monospace}[data-labs-diagnostics] [hidden]{display:none!important}@media(prefers-color-scheme:dark){[data-labs-diagnostics]{background:#222229;color:#e5e1e9;border-color:#aaa8b4}[data-labs-diagnostics] pre{background:#303038;color:#e5e1e9}[data-labs-diagnostics] button{color:#d8e2ff;border-color:#b0c6ff}[data-labs-diagnostics] button[aria-pressed=true],[data-labs-diagnostics] button.primary{background:#b0c6ff;color:#142e60}[data-labs-diagnostics] button:focus-visible,[data-labs-diagnostics] pre:focus-visible{outline-color:#b0c6ff}}';
host.append(css);
const el=(tag,text,parent)=>{const n=document.createElement(tag);n.textContent=text;parent.append(n);return n};
const bootAt=performance.now();
let startupChecks=0;
const readiness=(reason,recording=false,count=0,lastEventAgeMs=null)=>({schemaVersion:2,guards:guards(),startupChecks,scriptVersion:VERSION,boot:'OK',scope:'PRIVATE',permission:'USER_ATTESTED',auth:reason==='AUTH_WAIT'?'WAIT':(['UNKNOWN','SUSPENDED','STARTUP','STARTUP_TIMEOUT','LOCKED'].includes(reason)?'UNKNOWN':'CONTEXT_ONLY'),reason,recording:recording?'ON':'OFF',eventCount:count,lastEventAgeMs,heartbeatMs:int(performance.now()-bootAt,Number.MAX_SAFE_INTEGER)});
const readyText=r=>'BOOT '+r.boot+' | SCOPE '+r.scope+' | LIVE '+r.permission+' | AUTH '+r.auth+' | REC '+r.recording+' | '+r.reason+' | N='+r.eventCount+' | LAST='+ (r.lastEventAgeMs===null?'NONE':r.lastEventAgeMs+'ms')+' | HB='+r.heartbeatMs+'ms'+' | '+Object.entries(r.guards).map(([k,v])=>k.toUpperCase()+'='+v).join(' ')+' | CHECKS='+r.startupChecks;
const save=(blob,name)=>{const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
const readinessActions=(parent,get,feedback)=>{
 const action=(label,fn)=>{const b=el('button',label,parent);b.type='button';b.addEventListener('click',e=>{if(e.isTrusted)fn(e)})};
 action('Copy readiness',async()=>{try{await navigator.clipboard.writeText(JSON.stringify(get()));feedback.textContent='Readiness copied'}catch{feedback.textContent='Use readiness JSON instead'}});
 action('Readiness JSON',()=>save(new Blob([JSON.stringify(get())],{type:'application/json'}),'edsby-readiness-v2.json'));
};
const unsafeReason=()=>page()==='auth'||loginPresent()?'AUTH_WAIT':'UNKNOWN';
// One stable panel and one document-local lifecycle. No content persistence.
let consented=true,mode='aggressive';try{const stored=localStorage.getItem(PREF);if(modes.includes(stored))mode=stored}catch{}
let events=[],dropped=0,seq=0,rev=0,size=2,origin=performance.now(),lastPage=page(),pageAt=origin,paintTimer=0,locked=false;
let heartbeat=0,lastPoll=0,suspendedAt=null,started=false,terminal=false,expired=false;
const listeners=new AbortController();
const currentReadiness=()=>readiness(terminal?'AUTH_WAIT':auth()?(started?'SUSPENDED':expired?'STARTUP_TIMEOUT':'STARTUP'):mode==='off'?'MODE_OFF':'RECORDING',active(),events.length,events.length?int(performance.now()-origin-events[events.length-1].elapsedMs,Number.MAX_SAFE_INTEGER):null);

const launcher=el('button','Diagnostics',host);launcher.type='button';launcher.setAttribute('aria-expanded','true');
const panel=el('section','',host);panel.setAttribute('aria-label','Edsby Diagnostics');
el('h2','Edsby Diagnostics v'+VERSION,panel);el('p','Personal-use pilot | context signals only',panel);
const group=el('div','',panel);group.setAttribute('role','group');group.setAttribute('aria-label','Logging mode');
const status=el('p','',panel);status.setAttribute('role','status');
const readyStatus=el('p','',panel);readyStatus.setAttribute('aria-label','Diagnostic readiness');
const pre=el('pre','',panel);pre.setAttribute('aria-label','Recent sanitized diagnostics');pre.tabIndex=0;
const controls=el('div','',panel);const feedback=el('p','',panel);feedback.setAttribute('role','status');
const button=(label,fn,parent=controls)=>{const b=el('button',label,parent);b.type='button';b.addEventListener('click',e=>{if(e.isTrusted)fn(e)});return b};
const active=()=>consented&&!locked&&!terminal&&!auth()&&mode!=='off'&&suspendedAt===null;
const snapshotId=()=> 'snapshot-'+rev;
const PC=Object.freeze({'home':'HOME','child-activity':'CHILD','place':'PLACE'}),MC=Object.freeze({aggressive:'AGG',normal:'NRM',off:'OFF'});
const line=e=>{const m=e.metrics,p=PC[e.page];let code,detail='';switch(e.type){
case 'mode':code='PG';detail='MODE='+MC[m.mode];break;
case 'transition':code='NAV';detail='FROM='+PC[m.from];break;
case 'timing':code='TIM';detail='K='+({sample:'SMP',visible:'VIS',hidden:'HID'}[m.kind])+' AGE_MS='+m.categoryAgeMs;break;
case 'error':code='ERR';detail='OBS';break;
default:return '';
}return e.seq+' '+code+' '+p+' T='+e.elapsedMs+(detail?' '+detail:'')};
const report=(list=events)=>'EDSBY_DIAGNOSTICS_BEGIN\nV='+VERSION+' MODE='+MC[mode]+' '+snapshotId()+' N='+events.length+' DROP='+dropped+'\n'+list.map(line).join('\n')+'\nEDSBY_DIAGNOSTICS_END';
const recent=()=>{let list=events.slice(-100),s=report(list);while(s.length>12288&&list.length){list.shift();s=report(list)}return s};
const paint=()=>{if(locked)return;status.textContent=mode+' | '+page()+' | '+(terminal?'AUTH LOCK':auth()?'Suspended':mode==='off'?'Off':'Ready')+' | '+events.length+' events | '+dropped+' dropped';pre.textContent=recent();for(const m of modes){buttons[m].setAttribute('aria-pressed',String(m===mode));buttons[m].disabled=terminal}snap.disabled=!active();for(const b of controls.querySelectorAll('button'))if(['Copy JSON','Export JSON','Export ZIP'].includes(b.textContent))b.disabled=terminal||auth();paintReadiness();};
const paintReadiness=()=>{if(!locked)readyStatus.textContent=readyText(currentReadiness())};
const queuePaint=()=>{if(!paintTimer)paintTimer=setTimeout(()=>{paintTimer=0;paint()},120)};
const add=(type,metrics={})=>{
if(!active())return;
let data={};switch(type){
case 'transition':if(!pages.includes(metrics.from))return;data.from=metrics.from;break;
case 'mode':data.mode=mode;break;
case 'timing':data.kind=['sample','visible','hidden'].includes(metrics.kind)?metrics.kind:'sample';data.categoryAgeMs=int(metrics.categoryAgeMs);break;
case 'error':data.code='timing-failure';break;
default:return;
}
const e={seq:++seq,elapsedMs:int(performance.now()-origin,Number.MAX_SAFE_INTEGER),type,page:page(),metrics:data},cost=JSON.stringify(e).length+1;
while(events.length&&(events.length>=LIMIT||size+cost>BYTES-4096)){size-=JSON.stringify(events.shift()).length+1;dropped++}
events.push(e);size+=cost;rev++;queuePaint();
};
const structure=(force=false)=>{if(!active())return;try{const p=page(),changed=p!==lastPage;if(changed){add('transition',{from:lastPage});lastPage=p;pageAt=performance.now()}if(force||changed)add('timing',{kind:'sample',categoryAgeMs:performance.now()-pageAt})}catch{add('error')}};
const clearBuffer=()=>{events=[];dropped=0;seq=0;rev++;size=2;origin=performance.now();lastPage=page();pageAt=origin};
const lock=(exiting=false)=>{if(locked)return;clearBuffer();if(exiting){locked=true;listeners.abort();clearInterval(heartbeat);clearTimeout(paintTimer);host.remove();return}terminal=true;suspendedAt=null;paint()};
const reconcile=()=>{
 if(locked||terminal)return false;
 if(page()==='auth'||loginPresent()){lock();return false}
 const now=performance.now();
 if(auth()){
  if(suspendedAt===null)suspendedAt=now;
  if(!started&&startupChecks<21)startupChecks++;
  if(now-suspendedAt>=10000){if(!expired)clearBuffer();expired=true}
  return false
 }
 const resumed=suspendedAt!==null||!started;
 suspendedAt=null;expired=false;
 if(resumed){
  if(!started){origin=now;lastPage=page();pageAt=now;started=true;if(active()){add('mode');structure(true)}}
  else if(active()){if(!pages.includes(lastPage))lastPage=page();structure(true)}
 }
 return true
};
const setMode=m=>{if(locked||terminal||!modes.includes(m)||m===mode)return;mode=m;rev++;try{localStorage.setItem(PREF,m)}catch{}if(reconcile()&&active()){lastPage=page();pageAt=performance.now();add('mode');structure(true)}paint()};
const buttons={};for(const m of modes)buttons[m]=button(m[0].toUpperCase()+m.slice(1),()=>setMode(m),group);
button('Recheck readiness',()=>{reconcile();paint()},group);
const snap=button('Snapshot',()=>{structure(true);paint()});
button('Clear',()=>{clearBuffer();feedback.textContent='Logs cleared';paint()});
const payload=()=>JSON.stringify({schemaVersion:2,scriptVersion:VERSION,mode,snapshotId:snapshotId(),events,droppedEvents:dropped});
const allowed=()=>{if(!reconcile()){paint();return false}if(active())structure();return true};
const copy=button('Copy JSON',async()=>{if(!allowed())return;const data=payload();try{await navigator.clipboard.writeText(data);feedback.textContent='Copied '+JSON.parse(data).snapshotId}catch{feedback.textContent='Clipboard unavailable; use JSON or ZIP export'}});
copy.className='primary';
button('Export JSON',()=>{if(allowed())save(new Blob([payload()],{type:'application/json'}),'edsby-diagnostics-v2.json')});
// ZIP store method (no external dependencies, no compression). UTF-8 names and CRC32.
const crc32=a=>{let c=0xffffffff;for(const x of a){c^=x;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0)}return(c^0xffffffff)>>>0};
const zip=files=>{const enc=new TextEncoder(),parts=[],central=[];let offset=0,centralSize=0;const header=(n)=>{const a=new Uint8Array(n),v=new DataView(a.buffer);return{a,u16:(i,x)=>v.setUint16(i,x,true),u32:(i,x)=>v.setUint32(i,x,true)}};
for(const [name,text] of Object.entries(files)){const n=enc.encode(name),d=enc.encode(text),crc=crc32(d),l=header(30),c=header(46);l.u32(0,0x04034b50);l.u16(4,20);l.u16(6,0x800);l.u16(12,33);l.u32(14,crc);l.u32(18,d.length);l.u32(22,d.length);l.u16(26,n.length);c.u32(0,0x02014b50);c.u16(4,20);c.u16(6,20);c.u16(8,0x800);c.u16(14,33);c.u32(16,crc);c.u32(20,d.length);c.u32(24,d.length);c.u16(28,n.length);c.u32(42,offset);parts.push(l.a,n,d);central.push(c.a,n);offset+=30+n.length+d.length;centralSize+=46+n.length}
const end=header(22),n=Object.keys(files).length;end.u32(0,0x06054b50);end.u16(8,n);end.u16(10,n);end.u32(12,centralSize);end.u32(16,offset);return new Blob([...parts,...central,end.a],{type:'application/zip'})};
button('Export ZIP',()=>{if(!allowed())return;const data=payload();save(zip({'diagnostics.json':data,'summary.txt':recent(),'environment.json':JSON.stringify({scriptVersion:VERSION,snapshotId:snapshotId(),environment:'private-pilot',viewportWidth:int(innerWidth,10000),viewportHeight:int(innerHeight,10000)}),'schema.json':JSON.stringify(SCHEMA,null,2)}),'edsby-diagnostics-v2.zip')});
readinessActions(controls,()=>{reconcile();return currentReadiness()},feedback);
launcher.addEventListener('click',()=>{panel.hidden=!panel.hidden;launcher.setAttribute('aria-expanded',String(!panel.hidden))});
document.addEventListener('visibilitychange',()=>{if(!reconcile()||!active()||mode!=='aggressive')return;structure();add('timing',{kind:document.hidden?'hidden':'visible',categoryAgeMs:performance.now()-pageAt})},{signal:listeners.signal});
window.addEventListener('popstate',()=>{if(reconcile())structure();paint()},{signal:listeners.signal});
window.addEventListener('pagehide',()=>lock(true),{once:true});
document.body.append(host);reconcile();paint();
heartbeat=setInterval(()=>{if(locked)return;if(!host.isConnected&&document.body?.isConnected)document.body.append(host);if(terminal){paintReadiness();return}const now=performance.now();if(now-lastPoll>=(expired?1000:mode==='normal'?900:250)){lastPoll=now;if(reconcile())structure();paint()}},250);
})();
