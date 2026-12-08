// ==UserScript==
// @name         Balance Companion R0
// @namespace    local.balance-companion
// @version      0.2.1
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
    const seen = new Set();
    return data.rows.map((r,i)=>{
      const n=r[map.number], c=r[map.code];
      if (typeof n!=='string' || typeof c!=='string') fail(`Row ${i+1}: credentials must be text, not numbers. Preserve leading zeros.`);
      const number=n.trim().replace(/[ -]/g,''), code=c.trim();
      if (!/^\d{16}$/.test(number) || !/^\d{6}$/.test(code)) fail(`Row ${i+1}: expected 16-digit card number and 6-digit security code.`);
      if (seen.has(number)) fail(`Row ${i+1}: duplicate card number.`); seen.add(number);
      let expected; try { expected=map.expected>=0?money(r[map.expected]):null; } catch { fail(`Row ${i+1}: invalid expected amount.`); }
      return {number,code,expected,actual:null,recordedAt:null};
    });
  }
  const host=document.createElement('div'); host.id=ID;
  host.style.cssText='position:fixed;right:12px;bottom:12px;z-index:2147483647;width:min(380px,calc(100vw - 24px));';
  const root=host.attachShadow({mode:'closed'});
  root.innerHTML=`<style>
  :host{all:initial} *{box-sizing:border-box} section{font:14px/1.4 system-ui,sans-serif;color:#18212b;background:#fff;border:1px solid #aab5c1;border-radius:12px;box-shadow:0 5px 24px #0003;padding:12px;max-height:85vh;overflow:auto} header,.row{display:flex;gap:8px;align-items:center;justify-content:space-between} header{margin-bottom:10px} h2{font-size:16px;margin:0} small{color:#52606d} textarea,input,select,button{font:inherit} textarea,select,input[type=text]{width:100%;border:1px solid #aab5c1;border-radius:6px;padding:8px;color:#18212b;background:white} textarea{resize:vertical;min-height:70px} input[type=file]{width:100%;margin:6px 0} button{border:1px solid #aab5c1;background:#f1f5f9;color:#18212b;border-radius:6px;padding:7px 10px;cursor:pointer} button.primary{background:#183d60;color:white;border-color:#183d60} button:disabled{opacity:.5;cursor:default} .stack{display:grid;gap:7px;margin:10px 0} .status{overflow-wrap:anywhere;color:#394c60;margin:8px 0} .error{color:#a32020} label{display:block} [hidden]{display:none!important} .cards{max-height:150px;overflow:auto;display:grid;gap:4px} .card{display:flex;text-align:left;justify-content:space-between;width:100%;align-items:center} .card[aria-pressed=true]{border:2px solid #183d60;background:#e8f1fa} .total{font-variant-numeric:tabular-nums} .split>*{flex:1}
  </style><section aria-label="Balance Companion"><header><div><h2>Balance Companion <small>v0.2.1</small></h2><small>Local only · manual lookup</small></div><button id="close" aria-label="Close and clear">Close</button></header>
  <div id="importArea" class="stack"><label>Choose JSON, CSV or TSV<input id="file" type="file" accept=".json,.csv,.tsv,.txt,application/json,text/csv,text/tab-separated-values,text/plain"></label><label>Or paste data<textarea id="paste" placeholder="Paste JSON or header-based CSV / TSV" autocomplete="off" spellcheck="false"></textarea></label><button id="import" class="primary">Import pasted data</button></div>
  <div id="mapping" class="stack" hidden><small>Map the source columns.</small><label>Card number<select id="number"></select></label><label>Security code<select id="code"></select></label><label>Expected balance (optional)<select id="expected"></select></label><button id="apply" class="primary">Apply mapping</button></div>
  <div id="retention" class="stack" hidden><label><input id="retain" type="checkbox"> Restore after reload</label><label>Retention<select id="expiryMode"><option value="never">Until cleared (default)</option><option value="30">30 minutes</option><option value="60">1 hour</option><option value="1440">24 hours</option><option value="custom">Custom duration</option></select></label><label id="customExpiry" hidden>Custom duration (minutes)<input id="expiryMinutes" type="text" inputmode="numeric" autocomplete="off" placeholder="1–525600"></label><button id="applyExpiry" hidden>Apply retention change</button><small id="retentionNote">Opt-in: stores full card credentials in Tampermonkey, unencrypted. Use one tab; do not enable on shared devices. Clear, Close or disabling restoration deletes stored data. Optional expiry is checked while open and on reload.</small></div><div id="status" class="status" role="status" aria-live="polite">No data loaded.</div>
  <div id="work" class="stack" hidden><div id="summary" class="total"></div><div id="cards" class="cards"></div><button id="fill" class="primary" disabled>Fill selected card</button><small>Review the native form, then click its own Look Up Card button. No automatic submission.</small><label>Actual balance (manual)<input id="actual" type="text" inputmode="decimal" autocomplete="off" placeholder="0.00"></label><div class="row split"><button id="record" disabled>Record balance</button><button id="export">Export results</button></div></div>
  <button id="clear">Clear all data</button><small id="footer"> Reloading clears this session.</small></section>`;
  const $=id=>root.getElementById(id);
  let cards=[], pending=null, selected=-1, owned=null, generation=0;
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
    updateExpiryControls();
  }
  function requestedDuration(){
    const mode=$('expiryMode').value;
    if(mode==='never')return null;
    const raw=mode==='custom'?$('expiryMinutes').value.trim():mode;
    if(!/^\d+$/.test(raw)||Number(raw)<1||Number(raw)>MAX_MINUTES)fail('Enter a whole number of minutes from 1 to 525600.');
    return Number(raw);
  }
  function state(id,deadline,minutes){return {id,expiresAt:deadline,durationMinutes:minutes,cards,selected};}
  function detachSession(){sessionId=null;expiresAt=null;durationMinutes=null;stopTimer();setExpiryControls(null);retentionUI();}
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
    if(!sessionId||expire())return;
    try {if(currentStored())GM_setValue(KEY,state(sessionId,expiresAt,durationMinutes));}
    catch {status('Could not save reload state. Do not assume it will restore.',true);}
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
      sessionId=x.id;expiresAt=x.expiresAt;durationMinutes=minutes;cards=x.cards;selected=x.selected;
      $('importArea').hidden=true;$('actual').value=selected<0||cards[selected].actual===null?'':String(cards[selected].actual);
      display();setExpiryControls(minutes);retentionUI();scheduleExpiry();status('Session restored. Confirm selected card before recording a balance.');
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
    owned=null;
  }
  function reset(deleteStorage=true) {
    let deletionFailed=false; if(deleteStorage && canStore){try{removeStored();}catch{deletionFailed=true;}}
    generation++; clearOwned(); cards=[]; pending=null; selected=-1;
    $('paste').value=''; $('file').value=''; $('actual').value='';
    $('mapping').hidden=true; for(const key of Object.keys(fields)) $(key).replaceChildren();
    $('importArea').hidden=false; $('work').hidden=true; $('cards').replaceChildren(); $('summary').textContent='';
    status('No data loaded.');if(deletionFailed)fail('Memory cleared, but stored data could not be deleted. Retry Clear or delete it from Tampermonkey storage.');
  }
  function display() {
    $('work').hidden=!cards.length; $('cards').replaceChildren();
    const count=cards.filter(c=>c.actual!==null).length;
    const expected=cards.reduce((a,c)=>a+(c.expected??0),0), actual=cards.reduce((a,c)=>a+(c.actual??0),0);
    $('summary').textContent=`${count}/${cards.length} recorded · Expected ${cards.every(c=>c.expected!==null)?expected.toFixed(2):'partial / unknown'} · Recorded ${actual.toFixed(2)}`;
    cards.forEach((c,i)=>{const b=document.createElement('button'); b.type='button'; b.className='card'; b.setAttribute('aria-pressed',String(i===selected)); b.textContent=`#${i+1} · •••• ${c.number.slice(-4)}   ${c.actual===null?'Pending':c.actual.toFixed(2)}`; b.onclick=guarded(()=>{if(expire())return;selected=i;$('actual').value=c.actual===null?'':String(c.actual);display();save();}); $('cards').append(b);});
    $('fill').disabled=selected<0; $('record').disabled=selected<0;
  }
  function apply(map) {
    const next=convert(pending,map); if(sessionId)removeStored(); clearOwned(); cards=next; pending=null; selected=-1;
    $('mapping').hidden=true; for(const key of Object.keys(fields)) $(key).replaceChildren();
    $('paste').value=''; $('file').value=''; $('actual').value=''; $('importArea').hidden=true; display(); status('Imported. Select a card to begin.');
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
    if (review) status('Review the field mapping before importing.'); else apply(map);
  }
  function visible(el) {
    if (!el.isConnected || el.disabled || el.readOnly || el.type==='hidden' || el.closest('[hidden],[inert],[aria-hidden="true"]')) return false;
    return el.getClientRects().length>0 && getComputedStyle(el).visibility==='visible' && getComputedStyle(el).display!=='none';
  }
  function inputNames(el) {
    const ids=(el.getAttribute('aria-labelledby')||'').split(/\s+/).filter(Boolean);
    return [...Array.from(el.labels||[],l=>l.textContent),...ids.map(id=>document.getElementById(id)?.textContent),el.getAttribute('aria-label'),el.placeholder,el.name,el.id].filter(Boolean).map(norm);
  }
  function locate() {
    const inputs=[...document.querySelectorAll('input')].filter(el=>visible(el)&&['text','tel','password','number','search'].includes(el.type));
    const match=(aliases)=>inputs.filter(el=>inputNames(el).some(n=>aliases.includes(n)));
    const nums=match(['cardnumber','giftcardnumber','cardno']); const codes=match(['securitycode','sccode','accesscode','cardpin','pin']);
    if (nums.length!==1 || codes.length!==1 || nums[0]===codes[0] || nums[0].form!==codes[0].form) fail('Could not uniquely identify the visible native form. Open Card Lookup, or clear competing forms. No fields changed.');
    return [nums[0],codes[0]];
  }
  $('import').onclick=guarded(()=>{generation++;ingest($('paste').value);});
  $('file').onchange=async()=>{const f=$('file').files?.[0];const g=++generation;if(!f)return;try{if(f.size>2000000)fail('File exceeds 2 MB.');const text=await f.text();if(g===generation)ingest(text);}catch(e){if(g===generation)status(e instanceof Error?e.message:'File could not be read.',true);}finally{if(g===generation)$('file').value='';}};
  $('apply').onclick=guarded(()=>{if(!pending)fail('Import data first.');apply(Object.fromEntries(Object.keys(fields).map(k=>[k,Number($(k).value)])));});
  $('fill').onclick=guarded(()=>{
    if(expire())return; if(selected<0)fail('Select a card first.'); const c=cards[selected]; const [n,s]=locate();
    clearOwned(); owned=[[n,c.number],[s,c.code]];
    try { write(n,c.number); write(s,c.code); if(n.value!==c.number||s.value!==c.code)fail('Native form did not retain both values.'); }
    catch { clearOwned(); fail('Could not populate both fields reliably. Review the native form.'); }
    status(`Card #${selected+1} filled. Review and submit on the website.`);
  });
  $('record').onclick=guarded(()=>{if(expire())return;if(selected<0)fail('Select a card first.');const value=money($('actual').value.trim());if(value===null)fail('Enter the displayed balance first.');cards[selected].actual=value;cards[selected].recordedAt=new Date().toISOString();display();status('Balance recorded manually.');save();});
  $('export').onclick=guarded(()=>{if(expire())return;const safe=cards.map((c,i)=>({index:i+1,last4:c.number.slice(-4),expected:c.expected,actual:c.actual,recorded_at:c.recordedAt,source:'manual'}));const url=URL.createObjectURL(new Blob([JSON.stringify(safe,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='balance-results.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status('Sanitized export requested.');});
  $('clear').onclick=guarded(()=>reset()); $('close').onclick=guarded(()=>{reset();host.remove();});
  (document.body||document.documentElement).append(host);restore();
})();
