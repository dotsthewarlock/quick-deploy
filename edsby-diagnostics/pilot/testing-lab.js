// Testing Lab: bounded, passive, document-local. No native actions or content reads.
const createTestingLab=({doc,host,panel,el,button,now,ready,recording,reason,route,diagnostics,diagStats,exportAllowed,recheck,saveZip,limitBytes})=>{
 const profiles={quick:{steps:12,ms:300000,older:1,events:1000},standard:{steps:30,ms:900000,older:2,events:3000},extended:{steps:60,ms:1800000,older:3,events:5000}};
 const suites={
  Lifecycle:[['context','Check authenticated context','passive'],['recovery','Observe a naturally occurring readiness change','manual']],
  Navigation:[['home','Open native Home','route','home'],['school','Open a school page','route','school'],['district','Open a district page','route','district'],['calendar','Open Calendar','route','calendar'],['search','Open Search without submitting a query','route','search']],
  Children:[['child','Open a child activity page','route','child-activity'],['initials','Inspect selected child badge structure','passive'],['switch','Switch to the other child','switch']],
  Classes:[['course','Open a native class (e.g. homeroom)','class'],['course','Open another available class (e.g. math)','class'],['course','Open another available class (e.g. science)','class']],
  Feed:[['older','Click native Show Older Posts once','older'],['feed','Inspect loaded feed structure','passive'],['older','Expand older posts again if available','older']],
  Notifications:[['notification','Open native notifications; do not change preferences','manual'],['notification-target','Inspect a notification destination if appropriate','manual']],
  Messages:[['messages','Open Messages','route','messages'],['thread','Open a thread only if comfortable with native read-state changes','thread'],['thread-structure','Inspect thread structure; do not send anything','passive']],
  Capture:[['preview','Open Activity and preview loaded posts','signal','preview'],['capture','Select and capture one or more posts manually','signal','capture'],['duplicate','Preview and recapture an already captured post','signal','duplicate']],
  Review:[['filter','Use an Activity filter','signal','filter'],['review','Mark a captured post reviewed or unread','signal','review'],['export','Export private activity JSON locally','signal','export'],['import','Import that local file if appropriate','signal','import']],
  Responsive:[['resize','Resize the browser across desktop/mobile widths','resize'],['responsive','Inspect current layout structure','passive'],['continuity','Before any reload, export this test ZIP; reload ends the session','manual']]
 };
 const selectors={
  childRoot:'.xdl-root.BaseChild.BaseParentChild',feed:'.ParentStudentActivity .ParentStudentActivity-body-messages',
  posts:'.xds-FeedItemComponent-component.xds-feeds-feedItem-threadRoot.ParentStudentActivity-body-messages-item',
  body:'.xds-FeedItemComponent-contents .feedItemBody .InspectMarkdownField-mdbody',dates:'.FeedItemComponent-itembody-content-header-details-date[datetime]',
  selected:'.BaseParentChildSelector .BaseParentChildSelector-child-selected',badge:'.BaseParentChildSelector-child-selected .IconAndContentBox-icon-initials.profpic-initials',
  older:'button[aria-label="Show Older Posts"]',course:'a[href^="/p/Course/"],a[href^="/p/CourseSafe/"],a[href^="https://publicboard.edsby.com/p/Course/"],a[href^="https://publicboard.edsby.com/p/CourseSafe/"]',
  notifications:'[aria-label="Notifications" i],button[title="Notifications" i]',messages:'a[href^="/p/Messages/"],[aria-label="Messages"]',
  thread:'[role="listitem"],[role="treeitem"]',attachments:'.FeedItemContent-fileWrapper,.xds-attachmentList-file',
  alerts:'[role="alert"],[aria-busy="true"]',images:'img',controls:'a,button,[role="button"]'
 };
 const outcomes=['PASS','FAIL','PARTIAL','UNSUPPORTED','AMBIGUOUS','TIMEOUT','SKIPPED','NEEDS_EVIDENCE'];
 const signals=['preview','capture','duplicate','filter','review','export','import'];
 const reasons=['ok','rejected','context','stale','limit','initials','conflict','ambiguous','unavailable','unverified'];
 const enc=new TextEncoder();
 let session=null,rows=[],step=null,phase='Idle',manualPause=false,serial=0,aliases=new Map(),expansions=new Map(),lastText='';
 const count=sel=>Math.min(10000,Math.max(0,doc.querySelectorAll(sel).length-host.querySelectorAll(sel).length));
 const inspect=()=>Object.fromEntries(Object.entries(selectors).map(([k,v])=>[k,count(v)]));
 const alertPresent=()=>Array.from(doc.querySelectorAll('[role="alert"]')).some(n=>!host.contains(n)&&n.getClientRects().length&&!n.closest('[hidden],[aria-hidden="true"]'));
 const key=()=>doc.location.pathname+doc.location.hash;
 const alias=()=>{const k=doc.location.pathname;if(!aliases.has(k)&&aliases.size<128)aliases.set(k,aliases.size+1);return aliases.get(k)||0};
 const layout=()=>doc.defaultView.innerWidth<760?'compact':'wide';
 const snapshot=()=>({route:route(),context:alias(),layout:layout(),counts:inspect()});
 const bytes=x=>enc.encode(JSON.stringify(x)).length;
 const live=()=>session&&session.end===null;
 const controls=el('div','',panel);
 el('h2','Testing Lab',panel);el('p','Guided native discovery. You perform every provider action. No private text in test evidence.',panel);
 const profileLabel=el('label','Test profile ',controls),profile=el('select','',profileLabel);profile.setAttribute('aria-label','Test profile');
 for(const k of Object.keys(profiles)){const o=el('option',k,profile);o.value=k}profile.value='standard';
 const suiteLabel=el('label','Test suite ',controls),suite=el('select','',suiteLabel);suite.setAttribute('aria-label','Test suite');
 for(const k of ['Comprehensive',...Object.keys(suites)]){const o=el('option',k,suite);o.value=k}
 const start=button('Start test',()=>begin(),controls);
 const progress=el('p','',panel);progress.setAttribute('role','status');progress.setAttribute('aria-label','Testing progress');
 const task=el('p','',panel);task.setAttribute('aria-label','Current test action');
 const bar=el('progress','',panel);bar.setAttribute('aria-label','Test completion');bar.max=1;bar.value=0;
 const actions=el('div','',panel);
 const confirm=button('Done / assess',()=>manual('NEEDS_EVIDENCE'),actions);
 const unavailable=button('Unavailable',()=>manual('UNSUPPORTED'),actions);
 const skip=button('Skip test',()=>manual('SKIPPED'),actions);
 const pause=button('Pause test',()=>{if(live()){manualPause=!manualPause;step=null;phase=manualPause?'Paused':'Ready';paint()}},actions);
 const stop=button('Stop test',()=>finish('Stopped'),actions);
 const exportBtn=button('Export test ZIP',()=>exportEvidence(),actions);
 const clear=button('Clear test evidence',()=>{purge();paint()},actions);
 const details=el('details','',panel);el('summary','Recent test results',details);const recent=el('pre','',details);recent.setAttribute('aria-label','Recent test results');
 const style=el('style','',panel);style.textContent='[data-testing-lab] select{max-width:100%;min-height:44px;font:inherit;border-radius:8px;padding:4px;background:transparent;color:inherit}[data-testing-lab] label{display:flex;align-items:center;gap:6px;flex-wrap:wrap}[data-testing-lab] progress{width:100%;height:10px;accent-color:#465d92}[data-testing-lab] p{overflow-wrap:anywhere}[data-testing-lab] button{max-width:100%;overflow-wrap:anywhere}';
 const planFor=(which,p)=>{
  if(which!=='Comprehensive')return suites[which].slice(0,p.steps);
  const base=[...suites.Lifecycle,...suites.Navigation,...suites.Classes,...suites.Notifications,...suites.Messages,...suites.Children.slice(0,2),...suites.Feed,...suites.Capture,...suites.Children.slice(2),...suites.Review,...suites.Responsive];
  if(p.steps<=12)return [suites.Lifecycle[0],suites.Navigation[0],suites.Classes[0],suites.Notifications[0],...suites.Messages.slice(0,2),suites.Children[0],suites.Feed[0],...suites.Capture.slice(0,2),suites.Children[2],suites.Responsive[0]];
  if(p.steps<=30)return base.slice(0,p.steps);
  return [...base,...suites.Navigation,...suites.Classes,...suites.Notifications,...suites.Messages,...suites.Children,...suites.Feed,...suites.Capture,...suites.Review,...suites.Responsive].slice(0,p.steps);
 };
 function paint(){
  const ok=ready(),on=recording(),running=live();
  start.disabled=!ok||!on||running||!!session;profile.disabled=!!session;suite.disabled=!!session;
  confirm.disabled=unavailable.disabled=skip.disabled=!running||!step||manualPause||!ok||!on||doc.hidden||phase==='Paused: alert'||phase==='Paused: context';
  pause.disabled=!running;pause.textContent=manualPause?'Resume test':'Pause test';
  stop.disabled=!running;clear.disabled=!session;exportBtn.disabled=!session||!exportAllowed();
  bar.max=session?.plan.length||1;bar.value=rows.length;
  const status=session?phase+' | '+rows.length+'/'+session.plan.length+' steps | '+session.profile:'Idle — choose a suite';
  const next=step?(phase==='Open child activity first'?'Open a child activity page, then '+step.spec[1]:step.spec[1]):(running?'Waiting for a valid visible context.':'Start a test or export existing evidence.');
  const txt=status+'\n'+next;
  if(txt!==lastText){progress.textContent=status;task.textContent=next;recent.textContent=rows.slice(-12).map(x=>x.step+' '+x.test+' '+x.outcome+' '+x.reason).join('\n');lastText=txt}
 }
 function purge(){session=null;rows=[];step=null;manualPause=false;aliases.clear();expansions.clear();phase='Idle';lastText='';paint()}
 function finish(label){if(!live())return;session.end=now();session.endReason=label;step=null;phase=label;paint()}
 function begin(){
  recheck();if(!ready()||!recording()||session)return;
  const p=profiles[profile.value],plan=planFor(suite.value,p);
  if(diagStats().events>=p.events||diagStats().bytes>limitBytes-65536){phase='Clear diagnostics after export before starting';progress.textContent=phase;return}
  session={profile:profile.value,suite:suite.value,plan,start:now(),end:null,endReason:null};rows=[];aliases.clear();expansions.clear();manualPause=false;serial=0;phase='Ready';sync();
 }
 function budget(){if(!session)return null;return {events:Math.max(0,profiles[session.profile].events-rows.length),bytes:Math.max(0,limitBytes-bytes(rows)*3-32768)}}
 function complete(outcome,why,after,metrics={}){
  if(!step||!live())return;
  const row={step:rows.length+1,test:step.spec[0],outcome:outcomes.includes(outcome)?outcome:'NEEDS_EVIDENCE',reason:why,elapsedMs:Math.min(1800000,Math.round(now()-step.at)),before:step.before,after:after||step.before,metrics};
  const p=profiles[session.profile],next=[...rows,row];
  if(next.length+diagStats().events>p.events||bytes(next)*3+diagStats().bytes+32768>limitBytes){finish('Budget reached');return}
  rows.push(row);step=null;phase='Ready';
  if(rows.length>=session.plan.length)finish('Complete');else paint()
 }
 function manual(outcome){
  recheck();if(!live()||!step||!ready()||!recording()||doc.hidden||manualPause||alertPresent())return;
  if(outcome==='NEEDS_EVIDENCE'){if(step.observed===null){step.observed=now();step.manual=true;step.stable=0;step.last=null;phase='Settling';paint()}return}
  complete(outcome,outcome==='SKIPPED'?'user-skip':'control-unavailable',snapshot());
 }
 function mark(observed,metric){if(!step||step.observed!==null)return;step.observed=now();step.metric=metric||{};step.stable=0;step.last=null;step.lastSample=0;step.manual=observed==='manual';phase='Settling'}
 function signal(kind,data={}){
  if(!live()||!ready()||!recording()||doc.hidden)return;
  if(kind==='older'){
   const k=doc.location.pathname,p=profiles[session.profile],n=(expansions.get(k)||0)+1;expansions.set(k,n);
   if(n>p.older){if(step)complete('SKIPPED','expansion-budget',snapshot());finish('Expansion budget reached');return}
   if(step?.spec[2]==='older'&&route()==='child-activity'&&!manualPause&&!alertPresent())mark('observed',{expansions:n});return
  }
  if(!step||manualPause||alertPresent())return;
  const spec=step.spec;
  if(!signals.includes(kind)||spec[2]!=='signal')return;
  const wanted=spec[3];if(kind!==wanted&&!(wanted==='duplicate'&&kind==='capture'))return;
  const m={};for(const k of ['eligible','skipped','selected','captured','added','duplicates','updated','associated','records'])if(Number.isInteger(data[k]))m[k]=Math.max(0,Math.min(1000,data[k]));
  m.result=reasons.includes(data.result)?data.result:'unverified';
  mark('observed',m);
 }
 function sync(){
  if(!live()){paint();return}
  const p=profiles[session.profile],time=now();
  if(time-session.start>=p.ms){finish('Time limit');return}
  if(rows.length+diagStats().events>=p.events||bytes(rows)*3+diagStats().bytes+32768>=limitBytes){finish('Budget reached');return}
  if(!ready()||!recording()||doc.hidden){if(step){step=null}phase='Paused: context';paint();return}
  if(manualPause){phase='Paused';paint();return}
  if(alertPresent()){step=null;phase='Paused: alert';paint();return}
  if(!step){
   if(rows.length>=session.plan.length){finish('Complete');return}
   const spec=session.plan[rows.length];const before=snapshot();
   step={spec,at:time,before,key:key(),path:doc.location.pathname,observed:null,last:null,stable:0,lastSample:0,manual:false,metric:{}};
   phase='Awaiting action';
   if(spec[2]==='passive')mark('observed');
   if(spec[2]==='route'&&route()===spec[3])mark('observed');
   if(spec[2]==='older'){
    if(route()!=='child-activity'){phase='Open child activity first'}
    else if(!before.counts.older){complete('UNSUPPORTED','control-unavailable',before);return}
    else if((expansions.get(doc.location.pathname)||0)>=p.older){complete('SKIPPED','expansion-budget',before);return}
   }
  }
  const spec=step.spec,kind=spec[2],current=route();
  if(kind==='older'&&step.observed===null&&step.before.route!=='child-activity'&&current==='child-activity'){step.before=snapshot();step.path=doc.location.pathname;phase='Awaiting action';if(!step.before.counts.older){complete('UNSUPPORTED','control-unavailable',step.before);return}if((expansions.get(step.path)||0)>=p.older){complete('SKIPPED','expansion-budget',step.before);return}}
  if(step.observed===null){
   if(kind==='route'&&current===spec[3])mark('observed');
   if(kind==='switch'&&current==='child-activity'&&doc.location.pathname!==step.path)mark('observed');
   if(kind==='class'&&['course','course-safe'].includes(current)&&key()!==step.key)mark('observed');
   if(kind==='thread'&&current==='messages'&&key()!==step.key)mark('observed');
   if(kind==='resize'&&layout()!==step.before.layout)mark('observed');
  }
  if(step.observed!==null){
   if(time-step.observed>=10000){complete('TIMEOUT','settlement-timeout',snapshot(),step.metric);return}
   if(time-step.lastSample>=500){
    const after=snapshot(),signature=JSON.stringify(after);step.stable=signature===step.last?step.stable+1:0;step.last=signature;step.lastSample=time;
    if(time-step.observed>=2000&&step.stable>=2){
     let result='PASS',why='observed';
     if(step.manual){result='NEEDS_EVIDENCE';why='manual-outcome-unverified'}
     else if(kind==='passive'){
      if(spec[0]==='initials'&&(after.counts.selected!==1||after.counts.badge!==1)){result=after.counts.selected>1||after.counts.badge>1?'AMBIGUOUS':'UNSUPPORTED';why='selector-coverage'}
      else if(spec[0]==='feed'&&(!after.counts.feed||!after.counts.posts)){result='UNSUPPORTED';why='selector-coverage'}
      else if(spec[0]==='thread-structure'){result='PARTIAL';why='structure-only'}
     }else if(kind==='older'&&after.counts.posts<=step.before.counts.posts){result='PARTIAL';why='no-post-growth'}
     else if(kind==='signal'){
      if(step.metric.result!=='ok'){result=step.metric.result==='ambiguous'?'AMBIGUOUS':'FAIL';why=step.metric.result||'unverified'}
      else if(spec[3]==='preview'&&!step.metric.eligible){result='PARTIAL';why='no-eligible-posts'}
      else if(spec[3]==='duplicate'&&!step.metric.duplicates){result='NEEDS_EVIDENCE';why='no-duplicate-observed'}
     }else if(kind==='thread'){result='PARTIAL';why='thread-route-only'}
     complete(result,why,after,step.metric);return
    }
   }
  }
  paint()
 }
 function exportEvidence(){
  recheck();if(!session||!exportAllowed())return;
  const manifest={schemaVersion:1,profile:session.profile,suite:session.suite,planned:session.plan.length,completed:rows.length,status:session.endReason||phase,durationMs:Math.min(1800000,Math.round((session.end??now())-session.start)),limitations:['manual-provider-actions','structural-observation-only','document-local','native-acceptance-separate']};
  const files={'manifest.json':JSON.stringify(manifest),'diagnostics.json':JSON.stringify(diagnostics()),'tests.json':JSON.stringify(rows.map(({before,after,...x})=>x)),'discovery.json':JSON.stringify(rows.map(x=>({step:x.step,before:x.before,after:x.after}))),'anomalies.json':JSON.stringify(rows.filter(x=>x.outcome!=='PASS').map(x=>({step:x.step,test:x.test,outcome:x.outcome,reason:x.reason}))),'summary.txt':rows.map(x=>x.step+' '+x.test+' '+x.outcome+' '+x.reason).join('\n')};
  if(Object.values(files).reduce((n,x)=>n+enc.encode(x).length,0)+4096>limitBytes){phase='Evidence budget reached';paint();return}
  saveZip(files)
 }
 paint();return Object.freeze({sync,signal,purge,budget});
};
