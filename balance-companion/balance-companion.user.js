// ==UserScript==
// @name         Balance Companion R0
// @namespace    local.balance-companion
// @version      0.6.2
// @description  Local, manual lookup assistant for GetMyBalance
// @match        https://www.getmybalance.com/*
// @match        https://getmybalance.com/*
// @run-at       document-idle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @noframes
// ==/UserScript==
(() => {
  'use strict';
  if (location.protocol !== 'https:' || !['www.getmybalance.com','getmybalance.com'].includes(location.hostname) || window.top !== window.self) return;
  const ID = 'local-balance-companion-r0';
  if (document.getElementById(ID)) return;
  const norm = x => String(x ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const fields = {
    number: ['cardnumber','card','number','pan','giftcardnumber'],
    code: ['sccode','securitycode','accesscode','pin','securitypin','cardpin'],
    expected: ['markedvalue','expectedbalance','expectedvalue','value','amount','facevalue','denomination']
  };
  const fail = message => { throw new Error(message); };
  // RFC-style quoted fields, including escaped quotes and embedded line breaks.
  function delimited(s, delimiter) {
    const rows = []; let row = [], cell = '', quoted = false, closed = false;
    const push = () => { row.push(cell); cell = ''; closed = false; };
    const end = () => { push(); if (row.some(v => v.trim() !== '')) rows.push(row); row = []; };
    for (let i=0; i<s.length; i++) {
      const c = s[i];
      if (quoted) {
        if (c === '"' && s[i+1] === '"') { cell += '"'; i++; }
        else if (c === '"') { quoted = false; closed = true; }
        else cell += c;
      } else if (c === delimiter) push();
      else if (c === '\n' || c === '\r') { if (c === '\r' && s[i+1] === '\n') i++; end(); }
      else if (closed) { if (c !== ' ') fail('Unexpected character after quoted field.'); }
      else if (c === '"') { if (cell !== '') fail('Invalid quoted field.'); quoted = true; }
      else cell += c;
    }
    if (quoted) fail('Unclosed quoted field.');
    end(); return rows;
  }
  function parse(text) {
    const s = text.replace(/^\uFEFF/, '');
    if (!s.trim()) fail('Choose a file or paste data first.');
    if (s.length > 2000000) fail('Input exceeds the 2 MB text limit.');
    let rows, headers;
    if (/^[\[{]/.test(s.trimStart())) {
      let obj; try { obj = JSON.parse(s); } catch { fail('Invalid JSON syntax.'); }
      rows = Array.isArray(obj) ? obj : obj?.cards;
      if (!Array.isArray(rows) || !rows.length || rows.some(r => !r || typeof r !== 'object' || Array.isArray(r))) fail('JSON must contain an array of card objects or a cards array.');
      headers = [...new Set(rows.flatMap(r => Object.keys(r)))];
      rows = rows.map(r => headers.map(h => Object.hasOwn(r,h) ? r[h] : ''));
    } else {
      // Count delimiters in the first logical record, ignoring quoted text.
      let quote = false, tabs = 0, commas = 0;
      for (let i=0; i<s.length; i++) {
        const c=s[i]; if (c==='"') { if (quote && s[i+1]==='"') i++; else quote=!quote; }
        else if (!quote) { if (c==='\n'||c==='\r') break; if(c==='\t') tabs++; if(c===',') commas++; }
      }
      if (!tabs && !commas) fail('CSV or TSV must include a header row.');
      const table = delimited(s,tabs?'\t':',');
      headers = (table.shift() || []).map(x=>x.trim()); rows=table;
      if (rows.some(r=>r.length!==headers.length)) fail('A row has a different column count than the header.');
    }
    if (!headers.length || headers.some(h=>!h.trim()) || new Set(headers.map(norm)).size!==headers.length) fail('Headers must be nonempty and distinct.');
    if (!rows.length || rows.length>500) fail('Import must contain 1 to 500 records.');
    return {headers,rows};
  }
  function candidates(headers, key) { return headers.map((h,i)=>fields[key].includes(norm(h))?i:-1).filter(i=>i>=0); }
  function money(x) {
    if (x === '' || x === null || x === undefined) return null;
    const s = String(x).trim();
    if (!/^\d+(\.\d{1,2})?$/.test(s) || !Number.isFinite(Number(s)) || Number(s)>1e9) fail('Amounts must be nonnegative decimal numbers.');
    return Number(s);
  }
  function convert(data, map) {
    if (map.number<0 || map.code<0 || new Set([map.number,map.code,...(map.expected>=0?[map.expected]:[])]).size !== (map.expected>=0?3:2)) fail('Select distinct card number and security code columns.');
    return data.rows.map((r,i)=>{
      const n=r[map.number], c=r[map.code];
      if (typeof n!=='string' || typeof c!=='string') fail(`Row ${i+1}: credentials must be text, not numbers. Preserve leading zeros.`);
      const number=n.trim().replace(/[ -]/g,''), code=c.trim();
      if (!/^\d{16}$/.test(number) || !/^\d{6}$/.test(code)) fail(`Row ${i+1}: expected 16-digit card number and 6-digit security code.`);
      let expected; try { expected=map.expected>=0?money(r[map.expected]):null; } catch { fail(`Row ${i+1}: invalid expected amount.`); }
      return {number,code,expected,actual:null,recordedAt:null,source:null};
    });
  }
  function planImport(incoming, existing, append, ignore) {
    const seen=new Map(), prior=new Map(existing.map(c=>[c.number,c])), added=[];let duplicates=0;
    for(const c of incoming){
      const p=seen.get(c.number)||(append?prior.get(c.number):null);
      if(p){if(p.code!==c.code||(p.expected!==null&&c.expected!==null&&p.expected!==c.expected))throw Error('Conflicting credentials or expected value for card ending '+c.number.slice(-4)+'. Review source.');
        if(!ignore)throw Error('Duplicate card ending '+c.number.slice(-4)+'. Enable Ignore duplicate cards or correct source.');
        duplicates++;continue;}
      seen.set(c.number,c);added.push(c);
    }
    const next=append?existing.concat(added):added;
    if(next.length>500)throw Error('Combined session exceeds 500 cards.');
    return {next,added,duplicates};
  }
  const host=document.createElement('div'); host.id=ID;
  host.style.cssText='position:fixed;right:12px;bottom:12px;z-index:2147483647;width:min(380px,calc(100vw - 24px));';
  const root=host.attachShadow({mode:'closed'});
  root.innerHTML=`<style>
  :host{all:initial} *{box-sizing:border-box} [hidden]{display:none!important}
  section{--surface:#f7f9fc;--card:#fff;--ink:#192c3d;--muted:#435568;--line:#718294;--primary:#365f86;--on-primary:#fff;--tonal:#dce8f6;--on-tonal:#153b5b;--good:#21653f;--error:#a51d26;--track:#bfcedd;font:14px/1.45 system-ui,sans-serif;color:var(--ink);background:var(--surface);border:1px solid var(--line);border-radius:20px;box-shadow:0 4px 20px #0003;max-height:calc(100dvh - 24px);display:flex;flex-direction:column;overflow:hidden;color-scheme:light}
  @media(prefers-color-scheme:dark){section{--surface:#171e26;--card:#222c37;--ink:#e7eef6;--muted:#c0cddd;--line:#8b9bad;--primary:#a9cef6;--on-primary:#122e4a;--tonal:#30465e;--on-tonal:#d5e8ff;--good:#a0e0b4;--error:#ffb4b9;--track:#43576b;color-scheme:dark}}
  header,.row{display:flex;gap:8px;align-items:center;justify-content:space-between} header{padding:8px 12px;flex-shrink:0;border-bottom:1px solid var(--line)} header>div:first-child{min-width:0} h2{font-size:16px;line-height:1.25;margin:0;font-weight:650} small{color:var(--muted);font-size:12px;line-height:1.4} #body{padding:12px 14px;overflow:auto;overscroll-behavior:contain;min-height:0} #body> *+*{margin-top:7px} textarea,input,select,button{font:inherit} textarea,select,input[type=text]{width:100%;border:1px solid var(--line);border-radius:10px;padding:10px;color:var(--ink);background:var(--card);min-height:44px} textarea{resize:vertical;min-height:76px} input[type=file]{width:100%;margin:6px 0;color:var(--ink)} input[type=file]::file-selector-button{font:inherit;padding:9px 12px;border-radius:20px;border:1px solid var(--line);background:var(--tonal);color:var(--on-tonal)} input[type=checkbox]{accent-color:var(--primary);width:18px;height:18px;vertical-align:middle;margin:8px 7px 8px 0}
  button{border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:24px;padding:9px 14px;min-height:44px;cursor:pointer;font-weight:550;overflow-wrap:anywhere} button.primary{background:var(--primary);color:var(--on-primary);border-color:var(--primary)} button.text{background:transparent;border-color:transparent;color:var(--primary)} button.danger{color:var(--error);background:transparent} button.icon{min-width:44px;padding:6px;font-size:20px;line-height:1} button:disabled{opacity:.5;cursor:default} button:hover:not(:disabled){box-shadow:inset 0 0 0 1px var(--line)} :focus-visible{outline:3px solid var(--primary);outline-offset:2px} .stack{display:grid;gap:8px} .status{overflow-wrap:anywhere;color:var(--muted);font-size:13px} .error{color:var(--error);font-weight:600} label{display:block} details{border-top:1px solid var(--line);padding-top:3px} details>summary{cursor:pointer;color:var(--ink);font-weight:600;padding:10px 0;min-height:44px} details[open]>summary{margin-bottom:6px} details> *+*{margin-top:7px} .cards{max-height:clamp(100px,28dvh,210px);overflow:auto;display:grid;gap:4px;padding:3px} .card{display:flex;text-align:left;justify-content:space-between;width:100%;align-items:center;border-radius:14px;gap:8px;padding:9px 11px;border-color:transparent;background:var(--card);min-height:52px} .card[aria-pressed=true]{border:1px solid var(--primary);background:var(--tonal);color:var(--on-tonal)} .card .label{display:grid;gap:1px;min-width:0} .card .amount{font-variant-numeric:tabular-nums;white-space:nowrap} .done{color:var(--good)} .total{font-variant-numeric:tabular-nums;background:var(--tonal);color:var(--on-tonal);padding:13px;border-radius:16px;display:grid;gap:5px} .total small{color:var(--on-tonal)} .big{font-size:26px;font-weight:650;line-height:1.2;overflow-wrap:anywhere} progress{width:100%;height:8px;border:0;border-radius:8px;overflow:hidden;background:var(--track);accent-color:var(--primary)} progress::-webkit-progress-bar{background:var(--track)} progress::-webkit-progress-value{background:var(--primary)} .split{flex-wrap:wrap} .split>*{flex:1 1 115px} .foot{display:block;padding-top:5px} .compact header{border-bottom:0} .compact h2{font-size:14px} .actions{display:flex;gap:2px;flex-shrink:0} @media(max-width:350px){header,#body{padding:9px} .actions{gap:0} button.icon{min-width:40px}}
  button,button.icon,details>summary{min-height:48px} button.icon{min-width:48px} .total{padding:8px 12px;border-radius:12px;gap:4px}.big{font-size:20px} progress{height:4px} .tabs button{flex:1;border:0;border-radius:0;background:transparent}.tabs button[aria-selected=true]{border-bottom:3px solid var(--primary);color:var(--primary)} #status{padding:8px 14px;flex-shrink:0} .lookupCompact #cardList,.lookupCompact #summary,.lookupCompact #tabs,.lookupCompact #settings,.lookupCompact #footer{display:none} .lookupCompact #body{max-height:35dvh} @media(max-width:600px){section{max-height:65dvh}}
  .importBar{flex-shrink:0;padding:4px 12px;border-bottom:1px solid var(--line)} .importBar button{width:100%} #importSurface{padding:8px;border:1px solid var(--line);border-radius:12px} .compact .importBar{display:none}
  </style><section id="panel" aria-label="MallGC"><header><div><h2>MallGC</h2><small id="subtitle">v0.6.2 · Local lookup</small></div><div class="actions"><button id="settingsOpen" class="icon text" aria-label="Settings" title="Settings">⚙</button><button id="move" class="icon text" aria-label="Move panel to other side" title="Move panel">↔</button><button id="minimize" class="icon text" aria-label="Minimize panel" aria-expanded="true" aria-controls="body" title="Minimize">−</button></div></header><div id="status" class="status" role="status" aria-live="polite">No data loaded.</div><div class="importBar"><button id="importOpen" class="primary" aria-controls="importSurface" aria-expanded="false">Import cards</button></div><div id="body"><div id="importSurface" class="stack" role="region" aria-label="Import cards"><div class="row"><strong>Import cards</strong><button id="importCancel" class="text">Cancel</button></div>
  <div id="importArea" class="stack"><small>16-digit card number, 6-digit PIN; expected balance optional. JSON strings preserve leading zeros.</small><label>Choose JSON, CSV or TSV<input id="file" type="file" accept=".json,.csv,.tsv,.txt,application/json,text/csv,text/tab-separated-values,text/plain"></label><label>Or paste data<textarea id="paste" placeholder="Paste JSON or header-based CSV / TSV" autocomplete="off" spellcheck="false"></textarea></label><button id="import" class="primary">Import pasted data</button></div>
  <div id="mapping" class="stack" hidden><small>Map the source columns.</small><label>Card number<select id="number"></select></label><label>Security code<select id="code"></select></label><label>Expected balance (optional)<select id="expected"></select></label><label>Import mode<select id="importMode"><option value="append">Append to existing cards</option><option value="replace">Replace session</option></select></label><label><input id="ignoreDuplicates" type="checkbox" checked> Ignore duplicate cards</label><small id="preview" role="status" aria-live="polite"></small><button id="apply" class="primary">Apply mapping</button></div>
  </div><div id="work" class="stack" hidden><div id="summary" class="total"></div><div id="tabs" class="row tabs" role="tablist" aria-label="Workspace"><button id="queueTab" role="tab" aria-selected="true" aria-controls="queueActions">Queue</button><button id="resultsTab" role="tab" aria-selected="false" aria-controls="cardList">Results</button></div><div id="queueActions" class="stack"><button id="fill" class="primary" disabled>Fill selected card</button><small id="nextHint">Review and submit using the website’s lookup button.</small><button id="skip" class="text">Skip card</button><button id="compactLookup" class="text">Compact lookup</button><button id="recheck" class="text" hidden>Prepare selected card again</button><details id="manual"><summary>Manual balance entry</summary><label>Actual balance<input id="actual" type="text" inputmode="decimal" autocomplete="off" placeholder="0.00"></label><button id="record" disabled>Record balance</button></details></div><details id="cardList" open><summary>Cards</summary><label>Filter<select id="filter"><option value="all">All</option><option value="pending">Pending</option><option value="done">Recorded</option><option value="exception">Discrepancies</option></select></label><div id="cards" class="cards" role="group" aria-label="Select card"></div></details><button id="export" class="text">Export results</button></div>
  <details id="settings"><summary>Settings &amp; data</summary><label><input id="autoPrepare" type="checkbox" disabled> Automatically prepare next card</label><small id="autoHint">Requires reload restoration. CAPTCHA and submission remain manual.</small>  <div id="retention" class="stack" hidden><label><input id="retain" type="checkbox"> Restore after reload</label><label>Retention<select id="expiryMode"><option value="never">Until cleared (default)</option><option value="30">30 minutes</option><option value="60">1 hour</option><option value="1440">24 hours</option><option value="custom">Custom duration</option></select></label><label id="customExpiry" hidden>Custom duration (minutes)<input id="expiryMinutes" type="text" inputmode="numeric" autocomplete="off" placeholder="1–525600"></label><button id="applyExpiry" hidden>Apply retention change</button><small id="retentionNote">Opt-in: stores full card credentials in Tampermonkey, unencrypted. Use one tab; do not enable on shared devices. Clear, Close or disabling restoration deletes stored data. Optional expiry is checked while open and on reload.</small></div><div class="row split"><button id="clear" class="danger">Clear all data</button><button id="close" class="danger">Close &amp; clear</button></div>
  <details id="diagnostics" class="stack"><summary>Diagnostics</summary><label><input id="diagOn" type="checkbox"> Enable local diagnostic log</label><small>Only event codes and structural counts. No credentials, balances, HTML or URLs. Up to 100 entries.</small><div class="row split"><button id="diagCopy">Copy diagnostics</button><button id="diagExport">Export JSON</button></div><button id="diagClear">Clear log / disable</button><textarea id="diagText" readonly hidden aria-label="Diagnostic report"></textarea></details></details>
  <small id="footer" class="foot"> Reloading clears this session.</small></div></section>`;
  const $=id=>root.getElementById(id);
  let tab="queue", skipped=new Set();
  let cards=[], pending=null, selected=-1, owned=null, generation=0, lookup=null;
  let autoPrepare=false, preparing=false, prepToken=0, prepTimer=null, filledIndex=-1;
  const listeners=new AbortController();
  function status(message,error=false) { $('status').textContent=message; $('status').classList.toggle('error',error); }
  function guarded(fn) { return (...args)=>{ try { fn(...args); } catch(e) { status(e instanceof Error?e.message:'Operation failed.',true); } }; }
  // Explicit opt-in, isolated userscript storage; null deadline means no expiry.
  const KEY='balance-companion-session-v2', MAX_MINUTES=525600, MAX_TIMER=2147483647;
  const canStore=typeof GM_getValue==='function' && typeof GM_setValue==='function' && typeof GM_deleteValue==='function';
  let sessionId=null, expiresAt=null, durationMinutes=null, timer=null;
  function stopTimer(){if(timer!==null)clearTimeout(timer);timer=null;}
  function updateExpiryControls(){
    $('customExpiry').hidden=$('expiryMode').value!=='custom';
    $('applyExpiry').hidden=!sessionId;
  }
  function setExpiryControls(minutes){
    $('expiryMode').value=minutes===null?'never':[30,60,1440].includes(minutes)?String(minutes):'custom';
    $('expiryMinutes').value=minutes===null?'':String(minutes);
    updateExpiryControls();
  }
  function retentionUI() {
    $('retain').checked=!!sessionId;
    $('footer').textContent=sessionId?(expiresAt===null?' Reload restoration enabled until cleared.':' Reload restoration enabled until '+new Date(expiresAt).toLocaleString()+'.'):' Reloading clears this session.';
    updateExpiryControls(); actionUI();
  }
  function requestedDuration(){
    const mode=$('expiryMode').value;
    if(mode==='never')return null;
    const raw=mode==='custom'?$('expiryMinutes').value.trim():mode;
    if(!/^\d+$/.test(raw)||Number(raw)<1||Number(raw)>MAX_MINUTES)fail('Enter a whole number of minutes from 1 to 525600.');
    return Number(raw);
  }
  function state(id,deadline,minutes){return {id,expiresAt:deadline,durationMinutes:minutes,cards,selected,lookup,autoPrepare};}
  function detachSession(){cancelPreparation();autoPrepare=false;lookup=null;sessionId=null;expiresAt=null;durationMinutes=null;stopTimer();setExpiryControls(null);retentionUI();}
  function removeStored() {
    if(canStore) GM_deleteValue(KEY);
    detachSession();
  }
  function scheduleExpiry() {
    stopTimer();
    if(!sessionId||expiresAt===null)return;
    timer=setTimeout(()=>{try{if(!expire())scheduleExpiry();}catch{status('Stored session could not be deleted. Delete it from Tampermonkey storage.',true);}},Math.min(MAX_TIMER,Math.max(0,expiresAt-Date.now())));
  }
  function expire() {
    if(!sessionId||expiresAt===null||Date.now()<expiresAt)return false;
    try{
      const old=GM_getValue(KEY,null);
      // Never let an old tab's timer delete a replacement session or newer deadline.
      if(old&&old.id===sessionId&&old.expiresAt===expiresAt)GM_deleteValue(KEY);
      detachSession();reset(false);status('Retention expired. Data cleared.');
    }catch{detachSession();reset(false);status('Retention expired; memory cleared, but stored data could not be deleted. Retry Clear.',true);}return true;
  }
  function currentStored(){
    const old=GM_getValue(KEY,null);
    if(!old||old.id!==sessionId||old.expiresAt!==expiresAt){detachSession();status('Stored session changed or was cleared elsewhere; reload restoration disabled.',true);return false;}
    return true;
  }
  function save() {
    if(!sessionId||expire())return false;
    try {if(currentStored()){GM_setValue(KEY,state(sessionId,expiresAt,durationMinutes));return true;}}
    catch {status('Could not save reload state. Do not assume it will restore.',true);}
    return false;
  }
  function restore() {
    if(!canStore)return;
    $('retention').hidden=false;
    try {
      const x=GM_getValue(KEY,null);if(x===null)return;
      const now=Date.now(), validAmount=v=>v===null||(typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1e9);
      // v0.2.0 sessions keep their original fixed deadline; no silent extension.
      const legacy=x&&x.durationMinutes===undefined;
      const minutes=legacy?30:x?.durationMinutes;
      const validPolicy=x&&(x.expiresAt===null?minutes===null: Number.isFinite(x.expiresAt)&&x.expiresAt>now&&Number.isInteger(minutes)&&minutes>=1&&minutes<=MAX_MINUTES&&x.expiresAt<=now+minutes*60000);
      if(!x||typeof x.id!=='string'||!validPolicy||!Array.isArray(x.cards)||x.cards.length<1||x.cards.length>500||x.cards.some(c=>!c||typeof c.number!=='string'||!/^\d{16}$/.test(c.number)||typeof c.code!=='string'||!/^\d{6}$/.test(c.code)||!validAmount(c.expected)||!validAmount(c.actual)||(c.recordedAt!==null&&typeof c.recordedAt!=='string'))||new Set(x.cards.map(c=>c.number)).size!==x.cards.length||!Number.isInteger(x.selected)||x.selected< -1||x.selected>=x.cards.length){GM_deleteValue(KEY);return;}
      sessionId=x.id;expiresAt=x.expiresAt;durationMinutes=minutes;cards=x.cards.map(c=>({number:c.number,code:c.code,expected:c.expected,actual:c.actual,recordedAt:c.recordedAt,source:c.actual===null?null:c.source==='auto'?'auto':'manual'}));selected=x.selected;autoPrepare=x.autoPrepare===true;
      lookup=validLookup(x.lookup)?{index:x.lookup.index,at:x.lookup.at}:null;diag('RESTORE');
      importUI(false);$('actual').value=selected<0||cards[selected].actual===null?'':String(cards[selected].actual);
      display();setExpiryControls(minutes);retentionUI();scheduleExpiry();status('Session restored. Confirm selected card before recording a balance.');
      if(x.lookup!=null&&!lookup){diag('STALE');save();}
    }catch{status('Could not restore or delete stored session. Check Tampermonkey storage.',true);}
  }
  $('expiryMode').onchange=updateExpiryControls;
  $('retain').onchange=guarded(()=>{
    if(!$('retain').checked){try{removeStored();status('Reload restoration disabled; stored data deleted.');}catch{retentionUI();fail('Could not delete stored data. Clear Tampermonkey storage manually.');}return;}
    if(!cards.length){retentionUI();fail('Import cards before enabling reload restoration.');}
    try{const minutes=requestedDuration(),id=crypto.randomUUID(),until=minutes===null?null:Date.now()+minutes*60000;GM_setValue(KEY,state(id,until,minutes));sessionId=id;expiresAt=until;durationMinutes=minutes;retentionUI();scheduleExpiry();status(minutes===null?'Reload restoration enabled until cleared.':'Reload restoration enabled with fixed expiry.');}catch(e){retentionUI();fail(e instanceof Error?e.message:'Could not enable reload restoration.');}
  });
  $('applyExpiry').onclick=guarded(()=>{
    if(expire()||!sessionId||!currentStored())return;
    const minutes=requestedDuration(),until=minutes===null?null:Date.now()+minutes*60000;
    GM_setValue(KEY,state(sessionId,until,minutes));expiresAt=until;durationMinutes=minutes;retentionUI();scheduleExpiry();status(minutes===null?'Retention changed to until cleared.':'Retention changed; fixed expiry starts now.');
  });
  function write(el,value) {
    const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')?.set;
    if (!setter) fail('Native input setter unavailable.');
    setter.call(el,value); el.dispatchEvent(new Event('input',{bubbles:true})); el.dispatchEvent(new Event('change',{bubbles:true}));
  }
  function clearOwned() {
    if (owned) { for (const [el,value] of owned) if (el.isConnected && el.value===value) { try { write(el,''); } catch {} } }
    owned=null;filledIndex=-1;
  }
  function reset(deleteStorage=true) {
    let deletionFailed=false; if(deleteStorage && canStore){try{removeStored();}catch{deletionFailed=true;}}
    generation++;skipped.clear();tab="queue";cancelPreparation();autoPrepare=false;clearOwned(); cards=[]; pending=null; selected=-1; lookup=null; clearDiagnostics();
    $('paste').value=''; $('file').value=''; $('actual').value='';
    $('mapping').hidden=true; for(const key of Object.keys(fields)) $(key).replaceChildren();
    importUI(true); $('work').hidden=true; $('manual').open=false; $('cards').replaceChildren(); $('summary').textContent='';
    $('subtitle').textContent='v0.6.2 · Local lookup';status('No data loaded.');if(deletionFailed)fail('Memory cleared, but stored data could not be deleted. Retry Clear or delete it from Tampermonkey storage.');
  }
  function display() {
    const list=$('cards'), active=root.activeElement, focusIndex=active?.dataset?.index, scroll=list.scrollTop;
    $('work').hidden=!cards.length; list.replaceChildren(); $('queueActions').hidden=tab==='results'; $('export').hidden=tab!=='results'; $('queueTab').setAttribute('aria-selected',String(tab==='queue')); $('resultsTab').setAttribute('aria-selected',String(tab==='results'));
    const count=cards.filter(c=>c.actual!==null).length, automatic=cards.filter(c=>c.actual!==null&&c.source==='auto').length;
    const expected=cards.reduce((a,c)=>a+(c.expected??0),0), actual=cards.reduce((a,c)=>a+(c.actual??0),0);
    const summary=$('summary'); summary.replaceChildren();
    const add=(tag,text,cls)=>{const node=document.createElement(tag);node.textContent=text;if(cls)node.className=cls;summary.append(node);};
    add('small',count===cards.length?'Total recorded balance':'Recorded balance · incomplete');add('div',actual.toFixed(2),'big');
    add('small',`${count}/${cards.length} recorded · ${automatic} captured · ${count-automatic} manual`);
    const progress=document.createElement('progress');progress.max=cards.length||1;progress.value=count;progress.setAttribute('aria-label','Card verification progress');summary.append(progress);
    add('small',`Expected ${cards.every(c=>c.expected!==null)?expected.toFixed(2):'partial / unknown'}`);
    cards.forEach((c,i)=>{const mismatch=c.actual!==null&&c.expected!==null&&Math.round(c.actual*100)!==Math.round(c.expected*100);const f=$('filter').value;if((f==='pending'&&c.actual!==null)||(f==='done'&&c.actual===null)||(f==='exception'&&!mismatch))return;const b=document.createElement('button'); b.type='button';b.className='card';b.dataset.index=String(i);b.setAttribute('aria-pressed',String(i===selected));
      const label=document.createElement('span');label.className='label';const title=document.createElement('span');title.textContent=`#${i+1} · •••• ${c.number.slice(-4)}`;const sub=document.createElement('small');sub.textContent=c.actual===null?(i===selected?'Selected · pending':'Pending'):(c.source==='auto'?'Captured automatically':'Recorded manually');if(mismatch){sub.textContent+=' · Discrepancy';sub.className='error';}else if(c.actual!==null)sub.className='done';else if(skipped.has(i))sub.textContent='Skipped · pending';label.append(title,sub);
      const amount=document.createElement('span');amount.className='amount';amount.textContent=c.actual===null?'—':c.actual.toFixed(2);b.append(label,amount);
      b.onclick=guarded(()=>{if(expire())return;cancelPreparation();selected=i;$('actual').value=c.actual===null?'':String(c.actual);display();save();});list.append(b);});
    list.scrollTop=scroll;if(focusIndex!==undefined)list.querySelector(`[data-index="${focusIndex}"]`)?.focus({preventScroll:true});
    actionUI(); $('record').disabled=selected<0;
    $('subtitle').textContent=cards.length?`${count} of ${cards.length} recorded · v0.6.2`:'v0.6.2 · Local lookup';
  }
  function importPlan(map){return planImport(convert(pending,map),cards,$('importMode').value==='append',$('ignoreDuplicates').checked);}
  function previewImport(){if(!pending)return;try{const p=importPlan(Object.fromEntries(Object.keys(fields).map(k=>[k,Number($(k).value)])));$('preview').textContent=`${pending.rows.length} rows · ${p.duplicates} duplicates excluded · ${p.added.length} imported · ${p.next.length} total`; $('apply').disabled=false;}catch(e){$('preview').textContent=e.message;$('apply').disabled=true;}}
  function apply(map) {
    if(expire())return;
    const p=importPlan(map);
    if(!p.added.length){status('All records are duplicates. No changes.');return;}
    if($('importMode').value==='append'&&cards.length){
      if(sessionId){const stored=GM_getValue(KEY,null);if(!stored||stored.id!==sessionId||stored.expiresAt!==expiresAt)fail('Stored session changed. Reload before importing.');}
      const before=cards, priorSelected=selected;
      cancelPreparation();cards=p.next;if(selected<0||cards[selected].actual!==null)selected=cards.findIndex(c=>c.actual===null);
      if(sessionId&&!save()){cards=before;selected=priorSelected;display();fail('Append could not be saved. Existing cards preserved.');}
      generation++;clearOwned();pending=null;$('mapping').hidden=true;for(const key of Object.keys(fields))$(key).replaceChildren();$('paste').value='';$('file').value='';$('actual').value=selected<0||cards[selected].actual===null?'':String(cards[selected].actual);importUI(false);display();status(`Added ${p.added.length} cards; ${p.duplicates} duplicates excluded.`);return;
    }
    const next=p.next; if(cards.length&&!window.confirm('Replace current cards and results? Export first if needed.'))return; generation++;skipped.clear();tab='queue';cancelPreparation();autoPrepare=false;if(sessionId){const stored=GM_getValue(KEY,null);if(!stored||stored.id!==sessionId||stored.expiresAt!==expiresAt)fail('Stored session changed in another tab. Reload before replacing.');removeStored();} clearOwned(); lookup=null; cards=next; pending=null; selected=0;
    $('mapping').hidden=true; for(const key of Object.keys(fields)) $(key).replaceChildren();
    $('paste').value=''; $('file').value=''; $('actual').value=''; importUI(false); display(); diag('IMPORT');status(canStore?'Imported. First card selected; enable Restore after reload in Settings for automatic capture.':'Imported. First card selected.');$('body').scrollTop=0;
  }
  function ingest(text) {
    pending=parse(text); $('mapping').hidden=false;
    const map={}; let review=false;
    for (const key of Object.keys(fields)) {
      const matches=candidates(pending.headers,key); const el=$(key); el.replaceChildren(new Option(key==='expected'?'None':'Choose column','-1'));
      pending.headers.forEach((h,i)=>el.add(new Option(h,String(i))));
      map[key]=matches.length===1?matches[0]:-1; el.value=String(map[key]);
      if (matches.length>1 || (key!=='expected'&&matches.length!==1)) review=true;
    }
    previewImport(); status(review?'Review the field mapping before importing.':'Mapping detected. Confirm import.');
  }
  function visible(el) {
    if (!el.isConnected || el.disabled || el.readOnly || el.type==='hidden' || el.closest('[hidden],[inert],[aria-hidden="true"]')) return false;
    return el.getClientRects().length>0 && getComputedStyle(el).visibility==='visible' && getComputedStyle(el).display!=='none';
  }
  function inputNames(el) {
    const ids=(el.getAttribute('aria-labelledby')||'').split(/\s+/).filter(Boolean);
    return [...Array.from(el.labels||[],l=>l.textContent),...ids.map(id=>document.getElementById(id)?.textContent),el.getAttribute('aria-label'),el.placeholder,el.name,el.id].filter(Boolean).map(norm);
  }
  function formCandidates() {
    const inputs=[...document.querySelectorAll('input')].filter(el=>visible(el)&&['text','tel','password','number','search'].includes(el.type));
    const match=(aliases)=>inputs.filter(el=>inputNames(el).some(n=>aliases.includes(n)));
    const nums=match(['cardnumber','giftcardnumber','cardno']); const codes=match(['securitycode','sccode','accesscode','cardpin','pin']);
    return {nums,codes,pair:nums.length===1&&codes.length===1&&nums[0]!==codes[0]&&nums[0].form&&nums[0].form===codes[0].form?[nums[0],codes[0]]:null};
  }
  $('import').onclick=guarded(()=>{generation++;ingest($('paste').value);});
  $('file').onchange=async()=>{const f=$('file').files?.[0];const g=++generation;if(!f)return;try{if(f.size>2000000)fail('File exceeds 2 MB.');const text=await f.text();if(g===generation)ingest(text);}catch(e){if(g===generation)status(e instanceof Error?e.message:'File could not be read.',true);}finally{if(g===generation)$('file').value='';}};
  for(const key of [...Object.keys(fields),'importMode','ignoreDuplicates'])$(key).addEventListener('change',previewImport);
  $('apply').onclick=guarded(()=>{if(!pending)fail('Import data first.');apply(Object.fromEntries(Object.keys(fields).map(k=>[k,Number($(k).value)])));});
  // Only the observed native modal trigger is eligible. No arbitrary links or submit controls.
  function navigationControls(){return [...document.querySelectorAll('a[data-bs-toggle="modal"][data-bs-target="#cardLookupModal"]')].filter(e=>shown(e)&&e.textContent.trim().replace(/\s+/g,' ')==='Check My Balance'&&(!e.getAttribute('href')||e.getAttribute('href')==='#'||e.getAttribute('href')==='#cardLookupModal')&&!e.closest('form')&&e.getAttribute('aria-disabled')!=='true');}
  function context(){const f=formCandidates(), result=scan(), nav=navigationControls();return {f,result,nav,page:f.pair?'lookup':f.nums.length||f.codes.length?'ambiguous':result.panels.length===1&&nav.length===1?'result':result.panels.length||nav.length?'ambiguous':'unknown'};}
  function isFilled(){return filledIndex===selected&&owned?.length===2&&owned.every(([el,v])=>visible(el)&&el.value===v);}
  function actionUI(){
    const btn=$('fill'), all=cards.length>0&&cards.every(c=>c.actual!==null), filled=isFilled();
    const page=context().page;
    btn.disabled=preparing||(!all&&(selected<0||filled));
    btn.textContent=preparing?'Preparing lookup…':all?'Export results':filled?'Awaiting manual lookup':page==='result'?'Prepare next card':page==='lookup'?'Fill selected card':'Prepare selected card';
    $('nextHint').textContent=preparing?'Opening native lookup.':filled?'Complete the CAPTCHA and submit using the native website.':all?'All cards recorded. Export or explicitly recheck a selected card.':page==='unknown'||page==='ambiguous'?'Open the native lookup manually if preparation is unavailable.':'CAPTCHA and submission remain manual.';
    $('skip').hidden=all;$('compactLookup').hidden=all&&!$('panel').classList.contains('lookupCompact');$('recheck').hidden=!all||selected<0||filled||preparing;
    $('autoPrepare').checked=autoPrepare;$('autoPrepare').disabled=!sessionId||!cards.length;
  }
  function cancelPreparation(){prepToken++;if(prepTimer!==null)clearTimeout(prepTimer);prepTimer=null;preparing=false;}
  function stopPreparation(event,message){cancelPreparation();diag(event);if(autoPrepare){autoPrepare=false;save();}actionUI();status(message,true);}
  function fillPair(pair,index,automatic){
    const c=cards[index], [n,s]=pair;
    if(automatic&&pair.some(el=>el.value!==''&&!owned?.some(([prev,v])=>prev===el&&el.value===v)))fail('Native fields already contain data. Review and prepare manually.');
    clearOwned();lookup=null;if(sessionId&&!save()&&automatic)fail('Session could not be saved. Prepare manually.');owned=[[n,c.number],[s,c.code]];
    try{write(n,c.number);write(s,c.code);if(n.value!==c.number||s.value!==c.code)fail('Native form did not retain both values.');}
    catch{clearOwned();fail('Could not populate both fields reliably. Review the native form.');}
    filledIndex=index;cancelPreparation();diag('FILL');actionUI();status(`Card #${index+1} filled. Complete CAPTCHA and submit on the website.`);
  }
  function prepare(automatic=false){
    if(expire()||preparing)return;
    if(selected<0){if(automatic)return;fail('Select a card first.');}
    if(automatic&&(!autoPrepare||!sessionId||cards[selected].actual!==null))return;
    const index=selected, x=context();diag('FORM_SCAN');
    if(isFilled())return;
    if(x.f.pair){try{fillPair(x.f.pair,index,automatic);}catch(e){stopPreparation('PREP_STOP',e.message);}return;}
    if(x.page!=='result'||document.querySelectorAll('#cardLookupModal').length!==1){stopPreparation('NAV_UNAVAILABLE','Could not uniquely identify the visible native form or lookup control. Open Card Lookup manually. No fields changed.');return;}
    const modal=document.querySelector('#cardLookupModal');if(shown(modal)){stopPreparation('NAV_UNAVAILABLE','Lookup is already open but its form is ambiguous. Review manually.');return;}
    preparing=true;const token=++prepToken;const deadline=performance.now()+2500;diag('NAV_OPEN');actionUI();
    const wait=()=>{
      if(token!==prepToken)return;
      if(!host.isConnected||selected!==index||expire()||(automatic&&(!autoPrepare||!sessionId))){cancelPreparation();actionUI();return;}
      const f=formCandidates();
      if(f.pair&&shown(modal)&&f.pair.every(e=>modal.contains(e))){diag('NAV_READY');try{fillPair(f.pair,index,automatic);}catch(e){stopPreparation('PREP_STOP',e.message);}return;}
      if(performance.now()>=deadline){stopPreparation('NAV_TIMEOUT','Lookup did not open with a unique form. Open it manually and retry.');return;}
      prepTimer=setTimeout(wait,50);
    };
    try{x.nav[0].click();wait();}catch{stopPreparation('NAV_UNAVAILABLE','Could not open the native lookup. Navigate manually.');}
  }
  $('fill').onclick=guarded(()=>{if(expire())return;if(cards.length&&cards.every(c=>c.actual!==null)){$('export').click();return;}prepare();});
  $('recheck').onclick=guarded(()=>prepare());
  $('autoPrepare').onchange=guarded(()=>{cancelPreparation();autoPrepare=!!sessionId&&$('autoPrepare').checked;if(!save())autoPrepare=false;diag(autoPrepare?'QUEUE_ON':'QUEUE_OFF');actionUI();});
  // Refresh the action label as the native modal is opened/closed or fields are edited.
  const modalObserver=new MutationObserver(()=>actionUI());
  for(const el of document.querySelectorAll('#cardLookupModal'))modalObserver.observe(el,{attributes:true,attributeFilter:['class','style','aria-hidden','hidden']});
  document.addEventListener('input',e=>{if(e.target instanceof HTMLInputElement&&owned?.some(([el])=>el===e.target))actionUI();},{signal:listeners.signal});
  $('record').onclick=guarded(()=>{if(expire())return;cancelPreparation();if(selected<0)fail('Select a card first.');if(cards[selected].actual!==null&&!window.confirm('Correct the recorded balance?'))return;const value=money($('actual').value.trim());if(value===null)fail('Enter the displayed balance first.');cards[selected].actual=value;cards[selected].recordedAt=new Date().toISOString();cards[selected].source='manual';lookup=null;clearOwned();skipped.delete(selected);const next=cards.findIndex((c,i)=>c.actual===null&&!skipped.has(i));if(next>=0)selected=next;$('actual').value=cards[selected].actual===null?'':String(cards[selected].actual);display();diag('MANUAL');status('Balance recorded manually.');save();});
  $('export').onclick=guarded(()=>{if(expire())return;const safe=cards.map((c,i)=>({index:i+1,last4:c.number.slice(-4),expected:c.expected,actual:c.actual,recorded_at:c.recordedAt,source:c.source??(c.actual===null?null:'manual')}));const url=URL.createObjectURL(new Blob([JSON.stringify(safe,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='balance-results.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status('Sanitized export requested.');});
  // Result-page adapter: read only rendered, labeled values from the native card panel.
  const LOOKUP_MS=10*60*1000;
  function validLookup(x){return !!x&&Number.isInteger(x.index)&&x.index>=0&&x.index<cards.length&&Number.isFinite(x.at)&&x.at<=Date.now()&&Date.now()-x.at<=LOOKUP_MS;}
  function shown(el){return el.isConnected&&!el.closest('[hidden],[inert],[aria-hidden="true"]')&&el.getClientRects().length>0&&getComputedStyle(el).visibility==='visible';}
  function scan(){
    const panels=[...document.querySelectorAll('.cardInfoHeader')].filter(shown);
    const panel=panels.length===1?panels[0]:null;
    const masks=panel?[...panel.querySelectorAll('.gmb-pan-value')].filter(shown):[];
    const available=panel?[...panel.querySelectorAll('.gmb-detail-label')].filter(e=>shown(e)&&e.textContent.trim()==='Available').flatMap(e=>[...e.parentElement.querySelectorAll('.gmb-balance-value')].filter(shown)):[];
    const current=panel?[...panel.querySelectorAll('.gmb-detail-label')].filter(e=>shown(e)&&e.textContent.trim()==='Current').flatMap(e=>[...e.parentElement.querySelectorAll('.gmb-balance-value')].filter(shown)):[];
    return {panels,masks,available,current};
  }
  function parseAvailable(text){
    const m=/^\$((?:\d+|\d{1,3}(?:,\d{3})+))\.(\d{2})$/.exec(text.trim());
    if(!m)return null;const v=Number(m[1].replace(/,/g,'')+'.'+m[2]);return Number.isFinite(v)&&v<=1e9?v:null;
  }
  function capture(){
    const x=scan();diag('PAGE_SCAN');
    if(!lookup){if(x.panels.length)diag('NO_PENDING');return;}
    const request=lookup;lookup=null;
    // Consume the marker on the next load, even when capture fails. Never infer from selection alone.
    const reject=reason=>{autoPrepare=false;actionUI();diag(reason);save();status(`Automatic capture stopped (${reason}). Review the displayed result and record manually.`,true);};
    if(!validLookup(request))return reject('STALE');
    const nav=performance.getEntriesByType('navigation')[0]?.type;
    if(nav==='back_forward'||nav==='reload')return reject('STALE');
    if(x.panels.length!==1||x.masks.length!==1||x.available.length!==1)return reject('STRUCTURE');
    const mask=x.masks[0].textContent.trim().replace(/\s/g,'');
    const m=/^[•*xX]{12}(\d{4})$/.exec(mask);
    if(!m)return reject('IDENTITY');
    const matches=cards.map((c,i)=>c.number.endsWith(m[1])?i:-1).filter(i=>i>=0);
    if(matches.length!==1||matches[0]!==request.index)return reject('IDENTITY');
    const amount=parseAvailable(x.available[0].textContent);if(amount===null)return reject('AMOUNT');
    const c=cards[request.index],old={actual:c.actual,recordedAt:c.recordedAt,source:c.source},previousSelected=selected;
    Object.assign(c,{actual:amount,recordedAt:new Date().toISOString(),source:'auto'});
    const next=Array.from({length:cards.length},(_,offset)=>(request.index+1+offset)%cards.length).find(i=>cards[i].actual===null);
    selected=next===undefined?request.index:next;
    if(!save()){autoPrepare=false;Object.assign(c,old);selected=previousSelected;display();diag('SAVE_FAIL');status('Capture not saved. Record manually after checking retention.',true);return;}
    $('actual').value=cards[selected].actual===null?'':String(cards[selected].actual);
    display();diag('CAPTURE');status(`Available balance recorded for card #${request.index+1}. ${next===undefined?'All cards recorded.':`Card #${next+1} selected next.`}`);
    const row=$('cards').querySelector('[aria-pressed="true"]');if(row){const list=$('cards');list.scrollTop+=Math.max(0,row.getBoundingClientRect().bottom-list.getBoundingClientRect().bottom);if(row.getBoundingClientRect().top<list.getBoundingClientRect().top)list.scrollTop-=list.getBoundingClientRect().top-row.getBoundingClientRect().top;}
    if(next!==undefined&&autoPrepare)prepare(true);
  }
  // Observe native user submission without modifying or initiating it. Recheck both filled fields.
  document.addEventListener('submit',e=>{
    if(!e.isTrusted||!sessionId||expire())return;
    const previous=lookup;lookup=null;
    try{
      if(!owned||owned.length!==2||owned[0][0].form!==e.target||owned[1][0].form!==e.target){if(previous)save();return;}
      const i=cards.findIndex(c=>c.number===owned[0][1]&&c.code===owned[1][1]);
      if(i<0||owned.some(([el,v])=>!el.isConnected||el.value!==v)){save();diag('SUBMIT_MISMATCH');return;}
      lookup={index:i,at:Date.now()};if(save())diag('SUBMIT');else{lookup=null;diag('SAVE_FAIL');}
    }catch{lookup=null;diag('SAVE_FAIL');}
  },{capture:true,signal:listeners.signal});
  // Separate, bounded diagnostic storage; no generic event payloads or DOM text.
  const DIAG_KEY='balance-companion-diagnostics-v1', LIMIT=100;
  const EVENTS=new Set(['INIT','RESTORE','IMPORT','FORM_SCAN','FILL','SUBMIT','SUBMIT_MISMATCH','PAGE_SCAN','NO_PENDING','STALE','STRUCTURE','IDENTITY','AMOUNT','CAPTURE','SAVE_FAIL','MANUAL','ENABLE','QUEUE_ON','QUEUE_OFF','NAV_OPEN','NAV_READY','NAV_TIMEOUT','NAV_UNAVAILABLE','PREP_STOP']);
  let diagEnabled=false, log=[];
  function structure(){const x=scan();const c=context();return {panels:x.panels.length,masks:x.masks.length,available:x.available.length,current:x.current.length,forms:document.querySelectorAll('form').length,inputs:document.querySelectorAll('input:not([type="hidden"])').length,page:c.page,visibleNumber:c.f.nums.length,visibleCode:c.f.codes.length,navigation:c.nav.length,queue:autoPrepare};}
  const COUNT_KEYS=['panels','masks','available','current','forms','inputs'];
  function cleanEntry(e){if(!e||!EVENTS.has(e.event)||!Number.isSafeInteger(e.at)||e.at<0)return null;const out={event:e.event,at:e.at};for(const k of COUNT_KEYS){const v=e[k];if(!Number.isSafeInteger(v)||v<0||v>100000)return null;out[k]=v;}if(['lookup','result','ambiguous','unknown'].includes(e.page))out.page=e.page;for(const k of ['visibleNumber','visibleCode','navigation'])if(Number.isSafeInteger(e[k])&&e[k]>=0&&e[k]<=100000)out[k]=e[k];if(typeof e.queue==='boolean')out.queue=e.queue;return out;}
  function diagStore(){if(canStore)try{GM_setValue(DIAG_KEY,{enabled:true,log});}catch{$('diagOn').title='Diagnostic storage failed; current log is memory-only.';}}
  function diag(event){if(!diagEnabled||!EVENTS.has(event))return;const row=cleanEntry({event,at:Date.now(),...structure()});if(row){log.push(row);log=log.slice(-LIMIT);diagStore();}}
  function initDiagnostics(){if(canStore)try{const d=GM_getValue(DIAG_KEY,null);if(d?.enabled===true){diagEnabled=true;log=Array.isArray(d.log)?d.log.slice(-LIMIT).map(cleanEntry).filter(Boolean):[];}}catch{}$('diagOn').checked=diagEnabled;diag('INIT');}
  function clearDiagnostics(){diagEnabled=false;log=[];$('diagOn').checked=false;$('diagText').value='';$('diagText').hidden=true;if(canStore)try{GM_deleteValue(DIAG_KEY);}catch{$('diagOn').title='Diagnostic deletion failed; retry or clear extension storage.';}}
  function report(){return JSON.stringify({version:'0.6.2',enabled:diagEnabled,structure:structure(),events:log},null,2);}
  $('diagOn').onchange=()=>{if(!$('diagOn').checked)return clearDiagnostics();diagEnabled=true;diag('ENABLE');};
  $('diagClear').onclick=clearDiagnostics;
  $('diagCopy').onclick=async()=>{const text=report();try{await navigator.clipboard.writeText(text);status('Diagnostics copied.');}catch{const el=$('diagText');el.value=text;el.hidden=false;el.select();status('Select and copy the diagnostic text.');}};
  $('diagExport').onclick=()=>{const url=URL.createObjectURL(new Blob([report()],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='balance-diagnostics.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
  function importUI(open){if(open){$('importMode').value='append';$('ignoreDuplicates').checked=true;previewImport();}$('importSurface').hidden=!open;$('importArea').hidden=!open;$('importOpen').setAttribute('aria-expanded',String(open));$('importCancel').hidden=!cards.length;}
  $('importOpen').onclick=()=>{if(minimized)$('minimize').click();$('panel').classList.remove('lookupCompact');$('compactLookup').textContent='Compact lookup';importUI(true);$('body').scrollTop=0;$('file').focus();};
  $('importCancel').onclick=()=>{generation++;pending=null;$('paste').value='';$('file').value='';$('mapping').hidden=true;for(const key of Object.keys(fields))$(key).replaceChildren();importUI(false);$('importOpen').focus();};
  $('settingsOpen').onclick=()=>{$('settings').open=!$('settings').open;if($('settings').open)$('settings').scrollIntoView({block:'nearest'});};
  for(const name of ['queue','results']){$(name+'Tab').onclick=()=>{tab=name;display();};$(name+'Tab').onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();const other=name==='queue'?'results':'queue';$(other+'Tab').click();$(other+'Tab').focus();}};}
  $('filter').onchange=display;
  $('skip').onclick=guarded(()=>{if(expire()||selected<0)return;cancelPreparation();clearOwned();lookup=null;autoPrepare=false;skipped.add(selected);const next=cards.findIndex((c,i)=>c.actual===null&&!skipped.has(i));selected=next;$('actual').value='';display();save();status(next<0?'No unskipped pending cards. Select a card to resume.':'Skipped; next pending card selected.');});
  $('compactLookup').onclick=()=>{const compact=$('panel').classList.toggle('lookupCompact');$('compactLookup').textContent=compact?'Expand workspace':'Compact lookup';};
  let minimized=false,left=false;
  $('minimize').onclick=()=>{minimized=!minimized;$('body').hidden=minimized;$('panel').classList.toggle('compact',minimized);$('minimize').textContent=minimized?'+':'−';$('minimize').setAttribute('aria-label',minimized?'Restore panel':'Minimize panel');$('minimize').setAttribute('aria-expanded',String(!minimized));$('minimize').title=minimized?'Restore':'Minimize';host.style.width=minimized?'min(290px,calc(100vw - 24px))':'min(380px,calc(100vw - 24px))';};
  $('move').onclick=()=>{left=!left;host.style.left=left?'12px':'auto';host.style.right=left?'auto':'12px';};
  $('clear').onclick=guarded(()=>{if(window.confirm('Clear imported cards, balances, stored credentials and diagnostics?'))reset();});
  $('close').onclick=guarded(()=>{if(window.confirm('Close and clear imported cards, balances, stored credentials and diagnostics?')){reset();modalObserver.disconnect();listeners.abort();host.remove();}});
  (document.body||document.documentElement).append(host);initDiagnostics();importUI(true);restore();capture();actionUI();
})();
