// ==UserScript==
// @name         Edsby Diagnostic Companion
// @namespace    labs.quick-deploy.edsby-diagnostics
// @version      0.1.0
// @description  Synthetic-only diagnostic candidate; live activation on HOLD.
// @match        https://publicboard.edsby.com/*
// @noframes
// @grant        none
// @run-at       document-idle
// ==/UserScript==
(() => {
  'use strict';
  const VERSION='0.1.0', LIMIT=2000, BYTES=1048576;
  // No activation path on live Edsby in this release. The loopback path is
  // reachable only by explicit injection of these exact bytes in hosted fixtures.
  if (window.top!==window.self || location.hostname!=='127.0.0.1' ||
      location.pathname!=='/edsby-synthetic-fixture') return;
  const root=document.querySelector('main[data-labs-fixture-native="1"]');
  if (!root) return;
  const pages=['home','child-activity','classroom','school-news','unknown'];
  const auth=()=>!!document.querySelector('input[type="password"],[data-labs-auth]') ||
    !root.isConnected || !pages.slice(0,-1).includes(root.getAttribute('data-page'));
  const page=()=>pages.includes(root.getAttribute('data-page'))?root.getAttribute('data-page'):'unknown';
  if(auth()) return;
  const types=['start','pause','transition','structure','click','scroll','error'];
  const kinds=['button','link','other'];
  let events=[],dropped=0,seq=0,recording=false,origin=performance.now(),size=2,timer=0,scrollAt=-Infinity,lastPage=page(),observer=null;
  const int=(n,max=1000000)=>Math.max(0,Math.min(max,Math.floor(Number.isFinite(n)?n:0)));
  const host=document.createElement('aside'); host.setAttribute('data-labs-diagnostics','1');
  const shadow=host.attachShadow({mode:'closed'});
  const css=document.createElement('style');
  css.textContent=':host{position:fixed;right:12px;bottom:12px;z-index:2147483640;max-width:calc(100vw - 24px);color-scheme:light dark;font:14px/1.4 system-ui}section{box-sizing:border-box;width:330px;max-width:100%;max-height:75vh;overflow:auto;padding:16px;border-radius:24px;background:#faf8ff;color:#1b1b21;border:1px solid #777680;box-shadow:0 3px 12px #0003}h2{font-size:18px;margin:0 0 8px;font-weight:600}p{margin:6px 0}div{display:flex;gap:6px;flex-wrap:wrap}button{font:inherit;min-height:48px;border:1px solid #465d92;border-radius:100px;padding:6px 12px;background:transparent;color:#30477d;cursor:pointer}button:focus-visible{outline:3px solid #465d92;outline-offset:2px}button:disabled{opacity:.55;cursor:default}button.primary{background:#465d92;color:white}small{display:block;margin:8px 0}@media(prefers-color-scheme:dark){section{background:#222229;color:#e5e1e9;border-color:#aaa8b4}button{color:#d8e2ff;border-color:#b0c6ff}button.primary{background:#b0c6ff;color:#142e60}button:focus-visible{outline-color:#b0c6ff}}';
  shadow.append(css);
  const el=(tag,text,parent)=>{const n=document.createElement(tag);n.textContent=text;parent.append(n);return n};
  const panel=el('section','',shadow);panel.setAttribute('aria-label','Edsby Diagnostics');
  el('h2','Edsby Diagnostics v'+VERSION,panel);el('small','Synthetic fixture only · live HOLD',panel);
  const status=el('p','',panel);status.setAttribute('role','status');
  const controls=el('div','',panel);
  const button=(label,fn)=>{const b=el('button',label,controls);b.type='button';b.addEventListener('click',fn);return b};
  const update=()=>{status.textContent=(recording?'Recording':'Paused')+' · '+page()+' · '+events.length+' events · '+dropped+' dropped';start.disabled=recording||auth();pause.disabled=!recording;snap.disabled=!recording||auth()};
  const halt=()=>{recording=false;observer?.disconnect();clearTimeout(timer);timer=0;update()};
  const add=(type,metrics={})=>{
    if(!recording||auth()||!types.includes(type)){if(recording&&auth())halt();return}
    const e={seq:++seq,elapsedMs:int(performance.now()-origin,Number.MAX_SAFE_INTEGER),type,page:page(),metrics:{}};
    if(type==='structure'){for(const k of ['visibleItems','buttons'])e.metrics[k]=int(metrics[k]);e.metrics.loading=metrics.loading===true}
    if(type==='click')e.metrics.kind=kinds.includes(metrics.kind)?metrics.kind:'other';
    if(type==='transition')e.metrics.from=pages.includes(metrics.from)?metrics.from:'unknown';
    if(type==='error')e.metrics.code='observer-failure';
    const cost=JSON.stringify(e).length+1;
    while(events.length&&(events.length>=LIMIT||size+cost>BYTES-4096)){size-=JSON.stringify(events.shift()).length+1;dropped++}
    if(cost>BYTES-4096){dropped++;return}
    events.push(e);size+=cost;update();
  };
  const native=(n)=>n instanceof Element&&root.contains(n)&&!!n.closest('[data-labs-native-item]')&&!n.closest('[data-labs-extension]');
  const count=(sel)=>{let n=0;for(const e of root.querySelectorAll(sel)){if(native(e)&&e.getClientRects().length)n++}return n};
  const snapshot=()=>{if(!recording)return;if(auth()){halt();return}
    try{const p=page();if(p!==lastPage){add('transition',{from:lastPage});lastPage=p}
      add('structure',{visibleItems:count('[data-labs-feed-item]'),buttons:count('button'),loading:count('[data-labs-loading]')>0})
    }catch{add('error')}
  };
  const schedule=()=>{if(!recording||timer)return;timer=setTimeout(()=>{timer=0;snapshot()},120)};
  observer=new MutationObserver(schedule);
  const start=button('Start',()=>{if(auth()||recording)return;recording=true;lastPage=page();observer.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['data-page','hidden','aria-busy']});add('start');snapshot()});
  const pause=button('Pause',()=>{if(recording)add('pause');halt()});
  const snap=button('Snapshot',snapshot);
  const exportButton=button('Export JSON',()=>{
    if(auth()){halt();return}
    const payload=JSON.stringify({schemaVersion:1,scriptVersion:VERSION,events,droppedEvents:dropped});
    if(payload.length>BYTES)return;
    const url=URL.createObjectURL(new Blob([payload],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='edsby-diagnostics-v1.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
  });exportButton.className='primary';
  button('Clear',()=>{events=[];dropped=0;seq=0;size=2;origin=performance.now();update()});
  root.addEventListener('click',e=>{if(!e.isTrusted||!recording||!native(e.target))return;const t=e.target.closest('button,a');add('click',{kind:t?.tagName==='BUTTON'?'button':t?.tagName==='A'?'link':'other'})},true);
  root.addEventListener('scroll',e=>{if(!e.isTrusted||!recording||!native(e.target)||performance.now()-scrollAt<500)return;scrollAt=performance.now();add('scroll')},true);
  window.addEventListener('pagehide',()=>{halt();events=[];dropped=0;size=2;seq=0});
  document.body.append(host);update();
})();
