// ==UserScript==
// @name         Edsby Diagnostic Companion
// @namespace    labs.quick-deploy.edsby-diagnostics
// @version      0.1.4
// @description  Synthetic route/timing candidate; live activation on HOLD.
// @match        https://publicboard.edsby.com/*
// @noframes
// @grant        none
// @run-at       document-idle
// ==/UserScript==
(() => {
'use strict';
const VERSION='0.1.4', LIMIT=5000, BYTES=2097152, PREF='labs.edsby.diagnostics.mode';
if(window.top!==window.self || location.hostname!=='127.0.0.1' || location.port!=='8765' || !(location.pathname==='/edsby-synthetic-fixture'||location.pathname.startsWith('/p/')))return;
// The only registered adapter is synthetic. No provider selectors or live path.
const pages=['home','child-activity','classroom','school-news','place','unknown'], modes=['aggressive','normal','off'];
const fixtureAdapter=()=>{
 const root=document.querySelector('main[data-labs-fixture-native="1"]');
 if(!root)return null;
 const page=()=>pages.includes(root.getAttribute('data-page'))?root.getAttribute('data-page'):'unknown';
 const unsafe=()=>!root.isConnected||page()==='unknown'||!!document.querySelector('input[type="password"],[data-labs-auth]');
 const native=n=>n instanceof Element&&root.contains(n)&&!!n.closest('[data-labs-native-item]')&&!n.closest('[data-labs-extension]');
 const count=sel=>{let n=0;for(const e of root.querySelectorAll(sel))if(native(e)&&e.getClientRects().length)n++;return n};
 return Object.freeze({root,page,unsafe,native,metrics:()=>({visibleItems:count('[data-labs-feed-item]'),buttons:count('button'),disabledButtons:count('button:disabled'),loading:count('[data-labs-loading]')>0}),relevant:r=>(r.target===root&&r.type==='attributes')||native(r.target),observeOptions:{childList:true,subtree:true,attributes:true,attributeFilter:['data-page','hidden','aria-busy','disabled']},guardOptions:{childList:true,subtree:true,attributes:true,attributeFilter:['data-page','data-labs-auth','type']},requiresOptIn:location.search==='?pilot'});
};
// Classify route families only. No route identifier is retained or exported.
const routeCategory=path=>{
 if(/^\/p\/BasePublic\/?$/.test(path))return 'auth';
 if(/^\/p\/BaseParent\/[0-9]+\/?$/.test(path))return 'home';
 if(/^\/p\/BaseParentChild\/[0-9]+\/?$/.test(path))return 'child-activity';
 if(/^\/p\/Place\/[0-9]+\/?$/.test(path))return 'place';
 return 'unknown';
};
// Synthetic proof of the adapter contract, NOT a native authentication signal.
const routeFixtureAdapter=()=>{
 const root=document.querySelector('main[data-labs-session]');
 if(!root)return null;
 const page=()=>{const p=routeCategory(location.pathname);return p==='auth'?'unknown':p};
 const unsafe=()=>!root.isConnected||root.getAttribute('data-labs-session')!=='parent'||page()==='unknown'||!!document.querySelector('input[type="password"],[data-labs-auth]');
 return Object.freeze({root,page,unsafe,timingOnly:true,native:()=>false,guardOptions:{childList:true,subtree:true,attributes:true,attributeFilter:['data-labs-session','data-labs-auth','type']},requiresOptIn:true});
};
const adapter=location.pathname==='/edsby-synthetic-fixture'?fixtureAdapter():routeFixtureAdapter();
if(document.querySelector('[data-labs-diagnostics]'))return;
const SCHEMA={"$schema":"https://json-schema.org/draft/2020-12/schema","type":"object","additionalProperties":false,"required":["schemaVersion","scriptVersion","events","droppedEvents","mode","snapshotId"],"properties":{"schemaVersion":{"const":2},"scriptVersion":{"const":"0.1.4"},"droppedEvents":{"type":"integer","minimum":0},"events":{"type":"array","maxItems":5000,"items":{"type":"object","additionalProperties":false,"required":["seq","elapsedMs","type","page","metrics"],"properties":{"seq":{"type":"integer","minimum":1},"elapsedMs":{"type":"integer","minimum":0},"type":{"enum":["mode","transition","structure","click","scroll","error","timing"]},"page":{"enum":["home","child-activity","classroom","school-news","unknown","place"]},"metrics":{"type":"object"}},"allOf":[{"if":{"properties":{"type":{"const":"structure"}}},"then":{"properties":{"metrics":{"type":"object","properties":{"visibleItems":{"type":"integer","minimum":0,"maximum":1000000},"buttons":{"type":"integer","minimum":0,"maximum":1000000},"loading":{"type":"boolean"},"mutations":{"type":"integer","minimum":0,"maximum":1000000},"disabledButtons":{"type":"integer","minimum":0,"maximum":1000000},"readyMs":{"type":"integer","minimum":0,"maximum":1000000}},"required":["visibleItems","buttons","loading","mutations","disabledButtons","readyMs"],"additionalProperties":false}}}},{"if":{"properties":{"type":{"const":"click"}}},"then":{"properties":{"metrics":{"type":"object","properties":{"kind":{"enum":["button","link","other"]}},"required":["kind"],"additionalProperties":false}}}},{"if":{"properties":{"type":{"const":"transition"}}},"then":{"properties":{"metrics":{"type":"object","properties":{"from":{"enum":["home","child-activity","classroom","school-news","unknown","place"]}},"required":["from"],"additionalProperties":false}}}},{"if":{"properties":{"type":{"const":"error"}}},"then":{"properties":{"metrics":{"type":"object","properties":{"code":{"const":"observer-failure"}},"required":["code"],"additionalProperties":false}}}},{"if":{"properties":{"type":{"const":"scroll"}}},"then":{"properties":{"metrics":{"type":"object","properties":{},"required":[],"additionalProperties":false}}}},{"if":{"properties":{"type":{"const":"mode"}}},"then":{"properties":{"metrics":{"type":"object","properties":{"mode":{"enum":["aggressive","normal","off"]}},"required":["mode"],"additionalProperties":false}}}},{"if":{"properties":{"type":{"const":"timing"}}},"then":{"properties":{"metrics":{"type":"object","properties":{"kind":{"enum":["sample","visible","hidden"]},"categoryAgeMs":{"type":"integer","minimum":0,"maximum":1000000}},"required":["kind","categoryAgeMs"],"additionalProperties":false}}}}]}},"mode":{"enum":["aggressive","normal","off"]},"snapshotId":{"type":"string","pattern":"^snapshot-[0-9]+$"}}};
const int=(v,max=1000000)=>Math.max(0,Math.min(max,Math.floor(Number.isFinite(v)?v:0)));

const host=document.createElement('aside');host.setAttribute('data-labs-diagnostics','1');
const css=document.createElement('style');css.textContent='[data-labs-diagnostics]{position:fixed;bottom:12px;right:12px;width:min(380px,calc(100vw - 24px));max-height:80vh;overflow:auto;z-index:2147483640;box-sizing:border-box;padding:12px;border:1px solid #777680;border-radius:20px;background:#faf8ff;color:#1b1b21;font:14px/1.4 system-ui;box-shadow:0 3px 12px #0003;color-scheme:light dark}[data-labs-diagnostics] *{box-sizing:border-box}[data-labs-diagnostics] h2{font:600 17px/1.3 system-ui;margin:0}[data-labs-diagnostics] p{margin:6px 0}[data-labs-diagnostics] div{display:flex;gap:6px;flex-wrap:wrap}[data-labs-diagnostics] button{min-height:48px;border:1px solid #465d92;border-radius:100px;padding:6px 12px;color:#30477d;background:transparent;font:inherit;cursor:pointer}[data-labs-diagnostics] button[aria-pressed=true],[data-labs-diagnostics] button.primary{background:#465d92;color:white}[data-labs-diagnostics] button:focus-visible,[data-labs-diagnostics] pre:focus-visible{outline:3px solid #465d92;outline-offset:2px}[data-labs-diagnostics] button:disabled{opacity:.55;cursor:default}[data-labs-diagnostics] pre{height:80px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;margin:8px 0;padding:6px;background:#eeedf5;color:#1b1b21;border-radius:8px;font:11px/1.3 monospace}[data-labs-diagnostics] [hidden]{display:none!important}@media(prefers-color-scheme:dark){[data-labs-diagnostics]{background:#222229;color:#e5e1e9;border-color:#aaa8b4}[data-labs-diagnostics] pre{background:#303038;color:#e5e1e9}[data-labs-diagnostics] button{color:#d8e2ff;border-color:#b0c6ff}[data-labs-diagnostics] button[aria-pressed=true],[data-labs-diagnostics] button.primary{background:#b0c6ff;color:#142e60}[data-labs-diagnostics] button:focus-visible,[data-labs-diagnostics] pre:focus-visible{outline-color:#b0c6ff}}';
host.append(css);
const el=(tag,text,parent)=>{const n=document.createElement(tag);n.textContent=text;parent.append(n);return n};
const bootAt=performance.now();
const readiness=(reason,recording=false,count=0,lastEventAgeMs=null)=>({schemaVersion:1,scriptVersion:VERSION,boot:'OK',scope:'SYN',permission:'HOLD',auth:reason==='AUTH_WAIT'?'WAIT':reason==='UNKNOWN'?'UNKNOWN':'FIXTURE',reason,recording:recording?'ON':'OFF',eventCount:count,lastEventAgeMs,heartbeatMs:int(performance.now()-bootAt,Number.MAX_SAFE_INTEGER)});
const readyText=r=>'BOOT '+r.boot+' | SCOPE '+r.scope+' | LIVE '+r.permission+' | AUTH '+r.auth+' | REC '+r.recording+' | '+r.reason+' | N='+r.eventCount+' | LAST='+ (r.lastEventAgeMs===null?'NONE':r.lastEventAgeMs+'ms')+' | HB='+r.heartbeatMs+'ms';
const save=(blob,name)=>{const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
const readinessActions=(parent,get,feedback)=>{
 const action=(label,fn)=>{const b=el('button',label,parent);b.type='button';b.addEventListener('click',fn)};
 action('Copy readiness',async()=>{try{await navigator.clipboard.writeText(JSON.stringify(get()));feedback.textContent='Readiness copied'}catch{feedback.textContent='Use readiness JSON instead'}});
 action('Readiness JSON',()=>save(new Blob([JSON.stringify(get())],{type:'application/json'}),'edsby-readiness-v1.json'));
};
const unsafeReason=()=>routeCategory(location.pathname)==='auth'||document.querySelector('input[type="password"],[data-labs-auth]')?'AUTH_WAIT':'UNKNOWN';
const staticReadiness=reason=>{
 host.replaceChildren(css);
 el('h2','Edsby Diagnostics v'+VERSION,host);
 el('p','Synthetic fixture only | live HOLD',host);
 const fixed=readiness(reason);fixed.heartbeatMs=0;
 const pre=el('pre','EDSBY_READINESS_BEGIN\n'+readyText(fixed)+'\nEDSBY_READINESS_END',host);pre.setAttribute('aria-label','Diagnostic readiness');
 const actions=el('div','',host),feedback=el('p','',host);feedback.setAttribute('role','status');
 readinessActions(actions,()=>fixed,feedback);
 document.body.append(host);
};
if(!adapter||adapter.unsafe()){staticReadiness(unsafeReason());return}
const {root,page,native}=adapter,auth=adapter.unsafe;
let consented=!adapter.requiresOptIn;
let mode='aggressive';try{const p=localStorage.getItem(PREF);if(modes.includes(p))mode=p}catch{}if(!consented)mode='off';
let events=[],dropped=0,seq=0,rev=0,size=2,origin=performance.now(),lastPage=page(),pageAt=origin,mutationCount=0,timer=0,paintTimer=0,scrollAt=-Infinity,locked=false;
let heartbeat=0,lastPoll=0;
const listeners=new AbortController();
const currentReadiness=()=>readiness(auth()?unsafeReason():!consented?'OPT_IN':mode==='off'?'MODE_OFF':'RECORDING',active(),events.length,events.length?int(performance.now()-origin-events[events.length-1].elapsedMs,Number.MAX_SAFE_INTEGER):null);

const launcher=el('button','Diagnostics',host);launcher.type='button';launcher.setAttribute('aria-expanded','true');
const panel=el('section','',host);panel.setAttribute('aria-label','Edsby Diagnostics');
el('h2','Edsby Diagnostics v'+VERSION,panel);el('p','Synthetic fixture only | live HOLD',panel);
const group=el('div','',panel);group.setAttribute('role','group');group.setAttribute('aria-label','Logging mode');
const status=el('p','',panel);status.setAttribute('role','status');
const readyStatus=el('p','',panel);readyStatus.setAttribute('aria-label','Diagnostic readiness');
const pre=el('pre','',panel);pre.setAttribute('aria-label','Recent sanitized diagnostics');pre.tabIndex=0;
const controls=el('div','',panel);const feedback=el('p','',panel);feedback.setAttribute('role','status');
const button=(label,fn,parent=controls)=>{const b=el('button',label,parent);b.type='button';b.addEventListener('click',fn);return b};
const active=()=>consented&&!locked&&!auth()&&mode!=='off';
const snapshotId=()=> 'snapshot-'+rev;
const PC=Object.freeze({'home':'HOME','child-activity':'ACT','classroom':'CLS','school-news':'NEWS','place':'PLACE','unknown':'UNK'}),MC=Object.freeze({aggressive:'AGG',normal:'NRM',off:'OFF'}),KC=Object.freeze({button:'BTN',link:'LNK',other:'OTH'});
const line=e=>{const m=e.metrics,p=adapter.timingOnly&&e.page==='child-activity'?'CHILD':PC[e.page];let code,detail='';switch(e.type){
case 'mode':code='PG';detail='MODE='+MC[m.mode];break;
case 'transition':code='NAV';detail='FROM='+(adapter.timingOnly&&m.from==='child-activity'?'CHILD':PC[m.from]);break;
case 'timing':code='TIM';detail='K='+({sample:'SMP',visible:'VIS',hidden:'HID'}[m.kind])+' AGE_MS='+m.categoryAgeMs;break;
case 'structure':code='STR';detail='N='+m.visibleItems+' BTN='+m.buttons+' DIS='+m.disabledButtons+' LD='+Number(m.loading)+' MUT='+m.mutations+' RDY_MS='+m.readyMs;break;
case 'click':code='CLK';detail=KC[m.kind];break;
case 'scroll':code='SCR';break;
case 'error':code='ERR';detail='OBS';break;
default:return '';
}return e.seq+' '+code+' '+p+' T='+e.elapsedMs+(detail?' '+detail:'')};
const report=(list=events)=>'EDSBY_DIAGNOSTICS_BEGIN\nV='+VERSION+' MODE='+MC[mode]+' '+snapshotId()+' N='+events.length+' DROP='+dropped+'\n'+list.map(line).join('\n')+'\nEDSBY_DIAGNOSTICS_END';
const recent=()=>{let list=events.slice(-100),s=report(list);while(s.length>12288&&list.length){list.shift();s=report(list)}return s};
const paint=()=>{if(locked)return;status.textContent=mode+' | '+page()+' | '+events.length+' events | '+dropped+' dropped';pre.textContent=recent();for(const m of modes){buttons[m].setAttribute('aria-pressed',String(m===mode));buttons[m].disabled=!consented}snap.disabled=!active();paintReadiness();};
const paintReadiness=()=>{if(!locked){if(auth()){lock();return}readyStatus.textContent=readyText(currentReadiness())}};
const queuePaint=()=>{if(!paintTimer)paintTimer=setTimeout(()=>{paintTimer=0;paint()},120)};
const add=(type,metrics={})=>{
if(!active())return;
let data={};switch(type){
case 'structure':for(const k of ['visibleItems','buttons','disabledButtons','mutations','readyMs'])data[k]=int(metrics[k]);data.loading=metrics.loading===true;break;
case 'click':data.kind=['button','link','other'].includes(metrics.kind)?metrics.kind:'other';break;
case 'transition':data.from=pages.includes(metrics.from)?metrics.from:'unknown';break;
case 'mode':data.mode=mode;break;
case 'scroll':break;
case 'timing':data.kind=['sample','visible','hidden'].includes(metrics.kind)?metrics.kind:'sample';data.categoryAgeMs=int(metrics.categoryAgeMs);break;
case 'error':data.code='observer-failure';break;
default:return;
}
const e={seq:++seq,elapsedMs:int(performance.now()-origin,Number.MAX_SAFE_INTEGER),type,page:page(),metrics:data},cost=JSON.stringify(e).length+1;
while(events.length&&(events.length>=LIMIT||size+cost>BYTES-4096)){size-=JSON.stringify(events.shift()).length+1;dropped++}
events.push(e);size+=cost;rev++;queuePaint();
};
const structure=(force=false)=>{if(!active())return;try{const p=page(),changed=p!==lastPage;if(changed){add('transition',{from:lastPage});lastPage=p;pageAt=performance.now()}if(adapter.timingOnly){if(force||changed)add('timing',{kind:'sample',categoryAgeMs:performance.now()-pageAt})}else if(force||changed||mode==='aggressive')add('structure',{...adapter.metrics(),mutations:mode==='aggressive'?mutationCount:0,readyMs:performance.now()-pageAt});mutationCount=0}catch{add('error')}};
const disconnect=()=>{observer.disconnect();clearTimeout(timer);timer=0;mutationCount=0};
const lock=(exiting=false)=>{if(locked)return;locked=true;consented=false;disconnect();guard.disconnect();listeners.abort();clearInterval(heartbeat);clearTimeout(paintTimer);events=[];dropped=0;seq=0;rev=0;size=2;host.remove();if(!exiting)staticReadiness(unsafeReason())};
const observer=new MutationObserver(records=>{if(auth()){lock();return}if(!active())return;let relevant=0;for(const r of records){if(adapter.relevant(r))relevant++}if(!relevant)return;mutationCount=int(mutationCount+relevant);if(!timer)timer=setTimeout(()=>{timer=0;structure()},mode==='aggressive'?120:1000)});
const guard=new MutationObserver(()=>{if(auth())lock()});
const observe=()=>{if(active()&&!adapter.timingOnly)observer.observe(root,adapter.observeOptions)};
const setMode=m=>{if(locked||auth()){lock();return}if(!consented||!modes.includes(m)||m===mode)return;disconnect();mode=m;rev++;try{localStorage.setItem(PREF,m)}catch{}if(active()){if(adapter.timingOnly){lastPage=page();pageAt=performance.now()}observe();add('mode');structure(true)}paint()};
const buttons={};for(const m of modes)buttons[m]=button(m[0].toUpperCase()+m.slice(1),()=>setMode(m),group);
const optIn=button('Enable session',()=>{if(locked||auth()){lock();return}if(consented)return;consented=true;optIn.hidden=true;setMode('aggressive')},group);optIn.hidden=consented;
const snap=button('Snapshot',()=>{structure(true);paint()});
button('Clear',()=>{if(auth()){lock();return}events=[];dropped=0;seq=0;size=2;rev++;origin=performance.now();feedback.textContent='Logs cleared';paint()});
const payload=()=>JSON.stringify({schemaVersion:2,scriptVersion:VERSION,mode,snapshotId:snapshotId(),events,droppedEvents:dropped});
const allowed=()=>{if(auth()||locked){lock();return false}if(adapter.timingOnly&&active())structure();return true};
const copy=button('Copy JSON',async()=>{if(!allowed())return;const data=payload();try{await navigator.clipboard.writeText(data);feedback.textContent='Copied '+JSON.parse(data).snapshotId}catch{feedback.textContent='Clipboard unavailable; use JSON or ZIP export'}});
copy.className='primary';
button('Export JSON',()=>{if(allowed())save(new Blob([payload()],{type:'application/json'}),'edsby-diagnostics-v2.json')});
// ZIP store method (no external dependencies, no compression). UTF-8 names and CRC32.
const crc32=a=>{let c=0xffffffff;for(const x of a){c^=x;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0)}return(c^0xffffffff)>>>0};
const zip=files=>{const enc=new TextEncoder(),parts=[],central=[];let offset=0,centralSize=0;const header=(n)=>{const a=new Uint8Array(n),v=new DataView(a.buffer);return{a,u16:(i,x)=>v.setUint16(i,x,true),u32:(i,x)=>v.setUint32(i,x,true)}};
for(const [name,text] of Object.entries(files)){const n=enc.encode(name),d=enc.encode(text),crc=crc32(d),l=header(30),c=header(46);l.u32(0,0x04034b50);l.u16(4,20);l.u16(6,0x800);l.u16(12,33);l.u32(14,crc);l.u32(18,d.length);l.u32(22,d.length);l.u16(26,n.length);c.u32(0,0x02014b50);c.u16(4,20);c.u16(6,20);c.u16(8,0x800);c.u16(14,33);c.u32(16,crc);c.u32(20,d.length);c.u32(24,d.length);c.u16(28,n.length);c.u32(42,offset);parts.push(l.a,n,d);central.push(c.a,n);offset+=30+n.length+d.length;centralSize+=46+n.length}
const end=header(22),n=Object.keys(files).length;end.u32(0,0x06054b50);end.u16(8,n);end.u16(10,n);end.u32(12,centralSize);end.u32(16,offset);return new Blob([...parts,...central,end.a],{type:'application/zip'})};
button('Export ZIP',()=>{if(!allowed())return;const data=payload();save(zip({'diagnostics.json':data,'summary.txt':recent(),'environment.json':JSON.stringify({scriptVersion:VERSION,snapshotId:snapshotId(),environment:'synthetic',viewportWidth:int(innerWidth,10000),viewportHeight:int(innerHeight,10000)}),'schema.json':JSON.stringify(SCHEMA,null,2)}),'edsby-diagnostics-v2.zip')});
readinessActions(controls,()=>{if(auth()){lock();return readiness(unsafeReason())}return currentReadiness()},feedback);
launcher.addEventListener('click',()=>{panel.hidden=!panel.hidden;launcher.setAttribute('aria-expanded',String(!panel.hidden))});
if(!adapter.timingOnly){root.addEventListener('click',e=>{if(auth()){lock();return}if(!e.isTrusted||!active()||!native(e.target))return;const t=e.target.closest('button,a');add('click',{kind:mode==='normal'?'other':t?.tagName==='BUTTON'?'button':t?.tagName==='A'?'link':'other'})},{capture:true,signal:listeners.signal});
root.addEventListener('scroll',e=>{if(auth()){lock();return}if(mode!=='aggressive'||!e.isTrusted||!active()||!native(e.target)||performance.now()-scrollAt<500)return;scrollAt=performance.now();add('scroll')},{capture:true,signal:listeners.signal});
}else{document.addEventListener('visibilitychange',()=>{if(auth()){lock();return}if(!active()||mode!=='aggressive')return;structure();add('timing',{kind:document.hidden?'hidden':'visible',categoryAgeMs:performance.now()-pageAt})},{signal:listeners.signal});window.addEventListener('popstate',()=>{if(auth()){lock();return}structure()},{signal:listeners.signal});}
window.addEventListener('pagehide',()=>lock(true),{once:true});
document.body.append(host);guard.observe(document.body,adapter.guardOptions);observe();if(active()){add('mode');structure(true)}paint();heartbeat=setInterval(()=>{if(locked)return;if(auth()){lock();return}if(adapter.timingOnly){const now=performance.now();if(now-lastPoll>=(mode==='aggressive'?200:900)){lastPoll=now;structure()}}paintReadiness()},adapter.timingOnly?250:1000);
})();
