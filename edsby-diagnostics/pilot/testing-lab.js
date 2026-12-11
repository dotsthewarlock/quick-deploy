// Testing Lab: bounded, passive, document-local. No native actions or content reads.
const createTestingLab=({doc,host,panel,el,button,now,ready,recording,reason,route,diagnostics,diagStats,exportAllowed,recheck,saveZip,limitBytes})=>{
 const profiles={quick:{steps:12,ms:300000,older:1,events:1000},standard:{steps:30,ms:900000,older:2,events:3000},extended:{steps:60,ms:1800000,older:3,events:5000}};
 const suites={
  Lifecycle:[['context','Check authenticated context','passive'],['recovery','Observe a naturally occurring readiness change','manual']],
  Navigation:[['home','Open native Home','route','home'],['school','Open a school page','route','school'],['district','Open a district page','route','district'],['calendar','Open Calendar','route','calendar'],['calendar-context','Change the displayed calendar date manually','context','calendar'],['timetable','Open Timetable','route','timetable'],['place','Open an available Place','route','place'],['search','Open Search without submitting a query','route','search']],
  Children:[['child','Open a child activity page','route','child-activity'],['initials','Inspect selected child badge structure','passive'],['switch','Switch to the other child','switch']],
  Classes:[['course','Open a native class (e.g. homeroom)','class'],['course','Open another available class (e.g. math)','class'],['course','Open another available class (e.g. science)','class']],
  Feed:[['older','Click native Show Older Posts once','older'],['feed','Inspect loaded feed structure','passive'],['older','Expand older posts again if available','older']],
  Notifications:[['notification','Open native notifications; do not change preferences','menu'],['notification-target','Inspect a notification destination if appropriate','manual']],
  Messages:[['messages','Open Messages','route','messages'],['thread','Open a thread only if comfortable with native read-state changes','thread'],['thread-structure','Inspect thread structure; do not send anything','passive']],
  Capture:[['preview','Open Activity and preview loaded posts','signal','preview'],['capture','Select and capture one or more posts manually','signal','capture'],['duplicate','Preview and recapture an already captured post','signal','duplicate']],
  Review:[['filter','Use an Activity filter','signal','filter'],['review','Mark a captured post reviewed or unread','signal','review'],['export','Export private activity JSON locally','signal','export'],['import','Import that local file if appropriate','signal','import']],
  Responsive:[['resize','Resize the browser across desktop/mobile widths','resize'],['responsive','Inspect current layout structure','passive'],['continuity','Before any reload, export this test ZIP; reload ends the session','manual']]
 };
 const navFamilies={home:'BaseParent',school:'School',district:'District',calendar:'Calendar',timetable:'Timetable',place:'Place',search:'Search',messages:'Messages','child-activity':'BaseParentChild'};
 const navSelectors=Object.fromEntries(Object.entries(navFamilies).map(([k,f])=>[k,'a[href^="/p/'+f+'/"],a[href^="https://publicboard.edsby.com/p/'+f+'/"]']));
 const selectors={...navSelectors,
  childRoot:'.xdl-root.BaseChild.BaseParentChild',feed:'.ParentStudentActivity .ParentStudentActivity-body-messages',
  posts:'.xds-FeedItemComponent-component.xds-feeds-feedItem-threadRoot.ParentStudentActivity-body-messages-item',
  body:'.xds-FeedItemComponent-contents .feedItemBody .InspectMarkdownField-mdbody',dates:'.FeedItemComponent-itembody-content-header-details-date[datetime]',
  selected:'.BaseParentChildSelector .BaseParentChildSelector-child-selected',badge:'.BaseParentChildSelector-child-selected .IconAndContentBox-icon-initials.profpic-initials',
  older:'button[aria-label="Show Older Posts"]',course:'a[href^="/p/Course/"],a[href^="/p/CourseSafe/"],a[href^="https://publicboard.edsby.com/p/Course/"],a[href^="https://publicboard.edsby.com/p/CourseSafe/"]',
  notifications:'[aria-label="Notifications" i],button[title="Notifications" i]',messages:'a[href^="/p/Messages/"],[aria-label="Messages"]',
  thread:'[role="listitem"],[role="treeitem"]',attachments:'.FeedItemContent-fileWrapper,.xds-attachmentList-file',
  menus:'[role="menu"],[role="dialog"]',alerts:'[role="alert"],[aria-busy="true"]',images:'img',controls:'a,button,[role="button"]'
 };
 const outcomes=['PASS','FAIL','PARTIAL','UNSUPPORTED','AMBIGUOUS','TIMEOUT','SKIPPED','NEEDS_EVIDENCE','CONTROL_NOT_FOUND','NO_ACTION','SELECTOR_MISMATCH','NO_CHANGE'];
 const signals=['preview','capture','duplicate','filter','review','export','import'];
 const reasons=['ok','rejected','context','stale','limit','initials','conflict','ambiguous','unavailable','unverified'];
 const enc=new TextEncoder();
 let session=null,rows=[],step=null,phase='Idle',manualPause=false,aliases=new Map(),expansions=new Map(),lastText='',structures=[],planIndex=0,attempts=[],lastExpansion=-Infinity;
 const count=sel=>Math.min(10000,Math.max(0,doc.querySelectorAll(sel).length-host.querySelectorAll(sel).length));
 const inspect=()=>Object.fromEntries(Object.entries(selectors).map(([k,v])=>[k,count(v)]));
 const alertPresent=()=>Array.from(doc.querySelectorAll('[role="alert"]')).some(n=>!host.contains(n)&&n.getClientRects().length&&!n.closest('[hidden],[aria-hidden="true"]'));
 const key=()=>doc.location.pathname+doc.location.search+doc.location.hash;
 const alias=()=>{const k=key();if(!aliases.has(k)&&aliases.size<128)aliases.set(k,aliases.size+1);return aliases.get(k)||0};
 const layout=()=>doc.defaultView.innerWidth<760?'compact':'wide';
 const snapshot=()=>({route:route(),context:alias(),layout:layout(),counts:inspect()});
 const visibleCount=sel=>Array.from(doc.querySelectorAll(sel)).filter(n=>!host.contains(n)&&n.getClientRects().length&&!n.closest('[hidden],[aria-hidden="true"],[inert]')).slice(0,1000).length;
 const controlFor=spec=>spec[2]==='route'?spec[3]:spec[2]==='class'?'course':spec[2]==='older'?'older':spec[2]==='menu'?'notifications':null;
 const evidenceFor=spec=>{const k=controlFor(spec);return k&&selectors[k]?{selector:k,matches:count(selectors[k]),visible:visibleCount(selectors[k])}:null};
 const policy=kind=>kind==='older'?{deadline:3000,min:2000}:['switch','context','menu','thread','resize'].includes(kind)?{deadline:1000,min:250}:['route','class'].includes(kind)?{deadline:750,min:0}:{deadline:0,min:0};
 const bounded=(x,lo,hi)=>Math.max(lo,Math.min(hi,Number.isFinite(+x)?Math.round(+x):lo));
 // Only fixed names are emitted. Unrecognized classes/attributes are counted, never copied.
 const safeClasses=new Set(['xdl-root','BaseChild','BaseParentChild','body-BaseParentChild','ParentStudentActivity','ParentStudentActivity-body-messages','BaseParentChildSelector','BaseParentChildSelector-child-selected','IconAndContentBox-icon','IconAndContentBox-icon-initials','profpic-initials','xds-FeedItemComponent-component','xds-feeds-feedItem-threadRoot','ParentStudentActivity-body-messages-item','xds-FeedItemComponent-contents','feedItemBody','InspectMarkdownField-mdbody','FeedItemComponent-itembody-content-header-details-date','FeedItemContent-fileWrapper','xds-attachmentList-file','xds-MasterMobileControls-tabBar','MasterMobileControls-home','MasterMobileControls-messages','UserSidebar-wrap-controls']);
 const tags=new Set(['BODY','MAIN','NAV','HEADER','FOOTER','SECTION','ARTICLE','ASIDE','DIV','SPAN','A','BUTTON','UL','OL','LI','TIME','IMG','TABLE','TR','TD','TH','DIALOG','DETAILS','SUMMARY','P','H1','H2','H3','H4']);
 const roles=new Set(['navigation','main','region','button','link','list','listitem','tree','treeitem','menu','menuitem','dialog','tab','tablist','tabpanel','alert','status','heading','grid','row','cell']);
 const attrNames=['role','aria-label','aria-expanded','aria-selected','aria-current','aria-hidden','aria-busy','href','datetime','data-nid','data-thread','hidden','inert','title','id','class'];
 const structureRoots={navigation:'nav,[role="navigation"]',child:selectors.childRoot,feed:selectors.feed,messages:'main,[role="main"]',current:'main,[role="main"],nav,[role="navigation"]'};
 function captureStructure(){
  recheck();if(!session||!ready()||!recording()||doc.hidden||alertPresent()||structures.length>=4)return;
  const roots=Array.from(doc.querySelectorAll(structureRoots[scope.value]||structureRoots.current)).filter(n=>!host.contains(n)).slice(0,4);
  let nodes=[],visited=0,truncated=false;
  function walk(n,parent,depth){
   if(visited>=240||nodes.length>=160||depth>8){truncated=true;return}
   visited++;
   if(host.contains(n)||['SCRIPT','STYLE','LINK','META','INPUT','TEXTAREA','SELECT','FORM','IFRAME','OBJECT','EMBED','TEMPLATE','NOSCRIPT'].includes(n.tagName))return;
   const cls=Array.from(n.classList||[]),role=n.getAttribute('role'),idx=nodes.length;
   nodes.push({parent,tag:tags.has(n.tagName)?n.tagName:'OTHER',role:roles.has(role)?role:null,classes:cls.filter(c=>safeClasses.has(c)),unknownClasses:Math.min(100,cls.filter(c=>!safeClasses.has(c)).length),attributes:attrNames.filter(k=>n.hasAttribute(k)),visible:!!n.getClientRects().length&&!n.closest('[hidden],[aria-hidden="true"],[inert]')});
   for(const child of n.children){if(visited>=240||nodes.length>=160){truncated=true;break}walk(child,idx,depth+1)}
  }
  for(const root of roots)walk(root,-1,0);
  const entry={scope:scope.value,route:route(),context:alias(),nodes,truncated,selectors:inspect()};
  if(bytes([...structures,entry])>65536||bytes(rows)*3+bytes([...structures,entry])+diagStats().bytes+32768>limitBytes){structureStatus.textContent='Structure budget reached';return}
  structures.push(entry);structureStatus.textContent='Structure snapshots: '+structures.length+'/4'+(truncated?' (bounded)':'');paint()
 }
 const bytes=x=>enc.encode(JSON.stringify(x)).length;
 const live=()=>session&&session.end===null;
 const controls=el('div','',panel);
 el('h2','Testing Lab',panel);el('p','Guided native discovery. You perform every provider action. No private text in test evidence.',panel);
 const profileLabel=el('label','Test profile ',controls),profile=el('select','',profileLabel);profile.setAttribute('aria-label','Test profile');
 for(const k of Object.keys(profiles)){const o=el('option',k,profile);o.value=k}profile.value='standard';
 const suiteLabel=el('label','Test suite ',controls),suite=el('select','',suiteLabel);suite.setAttribute('aria-label','Test suite');
 for(const k of ['Comprehensive',...Object.keys(suites)]){const o=el('option',k,suite);o.value=k}
 const start=button('Start test',()=>begin(),controls);
 const retryLabel=el('label','Retry observation ',controls),retryMs=el('select','',retryLabel);retryMs.setAttribute('aria-label','Retry observation deadline');
 for(const v of [1000,2000,3000,6000,10000]){const o=el('option',(v/1000)+' s',retryMs);o.value=String(v)}retryMs.value='3000';
 const waitLabel=el('label','Retry action window ',controls),waitMs=el('select','',waitLabel);waitMs.setAttribute('aria-label','Retry action window');
 for(const v of [5000,10000,15000]){const o=el('option',(v/1000)+' s',waitMs);o.value=String(v)}waitMs.value='15000';
 const retry=button('Retry unresolved',()=>retryUnresolved(),controls);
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
 const structure=el('details','',panel);el('summary','Structural evidence',structure);
 const scopeLabel=el('label','Structure scope ',structure),scope=el('select','',scopeLabel);scope.setAttribute('aria-label','Structure scope');
 for(const k of Object.keys(structureRoots)){const o=el('option',k,scope);o.value=k}
 const structureButton=button('Capture structure',()=>captureStructure(),structure);
 const structureStatus=el('p','',structure);structureStatus.setAttribute('role','status');
 const evidenceStatus=el('p','',structure);evidenceStatus.setAttribute('aria-label','Evidence requests');
 const details=el('details','',panel);el('summary','Recent test results',details);const recent=el('pre','',details);recent.setAttribute('aria-label','Recent test results');
 const style=el('style','',panel);style.textContent='[data-testing-lab] select{max-width:100%;min-height:44px;font:inherit;border-radius:8px;padding:4px;background:transparent;color:inherit}[data-testing-lab] label{display:flex;align-items:center;gap:6px;flex-wrap:wrap}[data-testing-lab] progress{width:100%;height:10px;accent-color:#465d92}[data-testing-lab] p{overflow-wrap:anywhere}[data-testing-lab] button{max-width:100%;overflow-wrap:anywhere}';
 const planFor=(which,p)=>{
  if(which!=='Comprehensive')return suites[which].slice(0,p.steps);
  const base=[...suites.Lifecycle,...suites.Navigation,...suites.Classes,...suites.Notifications,...suites.Messages,...suites.Children.slice(0,2),...suites.Feed,...suites.Capture,...suites.Children.slice(2),...suites.Review,...suites.Responsive];
  if(p.steps<=12)return [suites.Lifecycle[0],suites.Navigation[0],suites.Classes[0],suites.Notifications[0],...suites.Messages.slice(0,2),suites.Children[0],suites.Feed[0],...suites.Capture.slice(0,2),suites.Children[2],suites.Responsive[0]];
  if(p.steps<=30)return base.filter(x=>!['recovery','notification-target','continuity','responsive'].includes(x[0])).slice(0,p.steps);
  return base.slice(0,p.steps);
 };
 const unresolved=()=>{const latest=new Map();for(const row of rows)latest.set(row.planId,row);return [...latest.values()].filter(x=>!['PASS','SKIPPED'].includes(x.outcome))};
 const evidenceRequests=()=>unresolved().map(x=>({step:x.step,test:x.test,priority:['CONTROL_NOT_FOUND','SELECTOR_MISMATCH','AMBIGUOUS'].includes(x.outcome)?1:2,scope:['home','school','district','calendar','calendar-context','timetable','place','search','course','notification','notification-target'].includes(x.test)?'navigation':['child','switch','initials'].includes(x.test)?'child':['older','feed','preview','capture','duplicate'].includes(x.test)?'feed':x.test.includes('thread')||x.test==='messages'?'messages':'current',reason:x.reason})).sort((a,b)=>a.priority-b.priority||a.step-b.step);
 function retryUnresolved(){
  recheck();if(!session||live()||!ready()||!recording()||doc.hidden||alertPresent())return;
  const p=profiles[session.profile],remaining=p.steps-rows.length,items=unresolved().filter(x=>x.attempt<3);
  if(remaining<=0||!items.length||now()-session.start>=p.ms)return;
  session.plan=items.slice(0,remaining).map(x=>({spec:session.original[x.planId],id:x.planId,retry:true}));planIndex=0;session.end=null;session.endReason=null;step=null;manualPause=false;phase='Ready';sync()
 }
 function paint(){
  const ok=ready(),on=recording(),running=live();
  start.disabled=!ok||!on||running||!!session;profile.disabled=!!session;suite.disabled=!!session;
  retry.disabled=!ok||!on||running||!session||!unresolved().some(x=>x.attempt<3)||rows.length>=profiles[session.profile].steps||now()-session.start>=profiles[session.profile].ms;retryMs.disabled=waitMs.disabled=running;structureButton.disabled=!session||!ok||!on||doc.hidden||structures.length>=4; evidenceStatus.textContent=evidenceRequests().slice(0,5).map(x=>x.test+': '+x.scope+' ('+x.reason+')').join('; ')||'No unresolved evidence requests';
  confirm.disabled=unavailable.disabled=skip.disabled=!running||!step||manualPause||!ok||!on||doc.hidden||phase==='Paused: alert'||phase==='Paused: context';
  pause.disabled=!running;pause.textContent=manualPause?'Resume test':'Pause test';
  stop.disabled=!running;clear.disabled=!session;exportBtn.disabled=!session||!exportAllowed();
  bar.max=session?.plan.length||1;bar.value=planIndex;
  const status=session?phase+' | '+planIndex+'/'+session.plan.length+' steps | '+session.profile+' | '+rows.length+' total':'Idle — choose a suite';
  const next=step?(phase==='Open child activity first'?'Open a child activity page, then '+step.spec[1]:step.spec[1]):(running?'Waiting for a valid visible context.':'Start a test or export existing evidence.');
  const txt=status+'\n'+next;
  if(txt!==lastText){progress.textContent=status;task.textContent=next;recent.textContent=rows.slice(-12).map(x=>x.step+' '+x.test+' '+x.outcome+' '+x.reason).join('\n');lastText=txt}
 }
 function purge(){session=null;rows=[];step=null;structures=[];attempts=[];planIndex=0;lastExpansion=-Infinity;manualPause=false;aliases.clear();expansions.clear();phase='Idle';lastText='';structureStatus.textContent='';paint()}
 function finish(label){if(!live())return;session.end=now();session.endReason=label;step=null;phase=label;paint()}
 function begin(){
  recheck();if(!ready()||!recording()||session)return;
  const p=profiles[profile.value],plan=planFor(suite.value,p);
  if(diagStats().events>=p.events||diagStats().bytes>limitBytes-65536){phase='Clear diagnostics after export before starting';progress.textContent=phase;return}
  session={profile:profile.value,suite:suite.value,original:plan,plan:plan.map((spec,id)=>({spec,id,retry:false})),start:now(),end:null,endReason:null};rows=[];structures=[];attempts=[];planIndex=0;aliases.clear();expansions.clear();lastExpansion=-Infinity;manualPause=false;phase='Ready';sync();
 }
 function budget(){if(!session)return null;return {events:Math.max(0,profiles[session.profile].events-rows.length),bytes:Math.max(0,limitBytes-bytes(rows)*3-bytes(structures)-32768)}}
 function complete(outcome,why,after,metrics={}){
  if(!step||!live())return;
  const elapsed=x=>x===null?null:Math.max(0,Math.min(1800000,Math.round(x)));
  const row={step:rows.length+1,planId:step.id,attempt:(attempts[step.id]||0)+1,test:step.spec[0],outcome:outcomes.includes(outcome)?outcome:'NEEDS_EVIDENCE',reason:why,elapsedMs:elapsed(now()-step.at),timing:{waitMs:elapsed((step.action??step.observed??now())-step.at),actionToDetectionMs:step.action!==null&&step.observed!==null?elapsed(step.observed-step.action):null,firstChangeMs:step.firstChange!==null?elapsed(step.firstChange-(step.action??step.at)):null,settlementMs:step.observed!==null&&['older','switch','context','thread','menu','resize'].includes(step.spec[2])?elapsed(now()-step.observed):null,actionObserved:step.action!==null,deadlineMs:step.deadline,actionWindowMs:step.actionWindow},control:step.control,before:step.before,after:after||step.before,metrics};
  const p=profiles[session.profile],next=[...rows,row];
  if(next.length+diagStats().events>p.events||bytes(next)*3+bytes(structures)+diagStats().bytes+32768>limitBytes){finish('Budget reached');return}
  rows.push(row);attempts[step.id]=row.attempt;planIndex++;step=null;phase='Ready';
  if(planIndex>=session.plan.length||rows.length>=p.steps)finish('Complete');else paint()
 }
 function manual(outcome){
  const intended=step;recheck();if(!live()||!step||step!==intended||!ready()||!recording()||doc.hidden||manualPause||alertPresent())return;
  if(outcome==='NEEDS_EVIDENCE'){if(step.observed===null){complete('NEEDS_EVIDENCE','manual-outcome-unverified',snapshot())}return}
  complete(outcome==='UNSUPPORTED'?'CONTROL_NOT_FOUND':outcome,outcome==='SKIPPED'?'user-skip':'user-control-unavailable',snapshot());
 }
 function mark(observed,metric){if(!step||step.observed!==null)return;step.observed=now();step.metric=metric||{};step.stable=0;step.last=null;step.lastSample=0;step.manual=observed==='manual';phase='Settling'}
 function signal(kind,data={}){
  if(!live()||!ready()||!recording()||doc.hidden)return;
  if(kind==='older'){
   lastExpansion=now();const k=doc.location.pathname,p=profiles[session.profile],n=(expansions.get(k)||0)+1;expansions.set(k,n);
   if(n>p.older){if(step)complete('SKIPPED','expansion-budget',snapshot());finish('Expansion budget reached');return}
   if(step?.spec[2]==='older'&&route()==='child-activity'&&!manualPause&&!alertPresent()){step.action=now();mark('observed',{expansions:n})}return
  }
  if(!step||manualPause||alertPresent())return;
  const spec=step.spec;
  if(kind==='native-action'){const k=spec[2],target=data.target,match=(k==='route'||k==='context')?target===spec[3]:k==='class'?['course','course-safe'].includes(target):k==='switch'?target==='child-activity':k==='thread'?target==='thread':k==='menu'?target==='notifications':false;if(step.action===null&&match)step.action=now();return}
  if(kind==='companion-action'){if(spec[2]==='signal'&&data.target===spec[3]&&step.action===null)step.action=now();return}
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
  if(rows.length+diagStats().events>=p.events||bytes(rows)*3+bytes(structures)+diagStats().bytes+32768>=limitBytes){finish('Budget reached');return}
  if(!ready()||!recording()||doc.hidden){if(step){step=null}phase='Paused: context';paint();return}
  if(manualPause){phase='Paused';paint();return}
  if(alertPresent()){step=null;phase='Paused: alert';paint();return}
  if(!step){
   if(planIndex>=session.plan.length||rows.length>=p.steps){finish('Complete');return}
   const entry=session.plan[planIndex],spec=entry.spec,before=snapshot(),pol=policy(spec[2]);
   if(spec[2]==='older'&&time-lastExpansion<2000){phase='Expansion cooldown';paint();return}
   step={spec,id:entry.id,at:time,before,key:key(),path:doc.location.pathname,observed:null,action:null,firstChange:null,last:null,stable:0,lastSample:0,manual:false,metric:{},control:evidenceFor(spec),deadline:entry.retry?Math.max(pol.min,bounded(retryMs.value,1000,10000)):pol.deadline,min:pol.min,actionWindow:entry.retry?bounded(waitMs.value,5000,15000):5000};
   phase='Awaiting action';
   if(spec[2]==='passive')mark('observed');
   if(spec[2]==='route'&&route()===spec[3])mark('observed');
   if(spec[2]==='older'){
    if(route()!=='child-activity'){phase='Open child activity first'}
    else if(!before.counts.older){complete('CONTROL_NOT_FOUND','control-unavailable',before);return}
    else if((expansions.get(doc.location.pathname)||0)>=p.older){complete('SKIPPED','expansion-budget',before);return}
   }
  }
  const spec=step.spec,kind=spec[2],current=route();
  if(kind==='older'&&step.observed===null&&step.before.route!=='child-activity'&&current==='child-activity'){step.before=snapshot();step.path=doc.location.pathname;phase='Awaiting action';if(!step.before.counts.older){complete('CONTROL_NOT_FOUND','control-unavailable',step.before);return}if((expansions.get(step.path)||0)>=p.older){complete('SKIPPED','expansion-budget',step.before);return}}
  if(step.observed===null){
   if(kind==='route'&&current===spec[3])mark('observed');
   if(kind==='switch'&&current==='child-activity'&&doc.location.pathname!==step.path)mark('observed');
   if(kind==='class'&&['course','course-safe'].includes(current)&&key()!==step.key)mark('observed');
   if(kind==='thread'&&current==='messages'&&key()!==step.key)mark('observed');
   if(kind==='context'&&current===spec[3]&&key()!==step.key)mark('observed');
   if(kind==='menu'&&step.action!==null&&count(selectors.menus)>step.before.counts.menus)mark('observed');
   if(kind==='resize'&&layout()!==step.before.layout)mark('observed');
   if(step.observed===null&&step.action!==null&&step.firstChange===null&&JSON.stringify(snapshot())!==JSON.stringify(step.before))step.firstChange=time;
   if(step.observed===null&&step.action!==null&&time-step.action>=Math.max(250,step.deadline)){complete('NO_CHANGE','action-without-recognized-outcome',snapshot());return}
   if(step.observed===null&&step.action===null&&time-step.at>=step.actionWindow){const control=step.control;complete(control&&!control.visible?'CONTROL_NOT_FOUND':'NO_ACTION',control&&!control.visible?'no-visible-selector':'action-window-expired',snapshot());return}
  }
  if(step.observed!==null){
   if(time-step.lastSample>=250||step.deadline===0){
    const after=snapshot(),signature=JSON.stringify(after);if(step.firstChange===null&&signature!==JSON.stringify(step.before))step.firstChange=time;
    step.stable=signature===step.last?step.stable+1:0;step.last=signature;step.lastSample=time;
    const elapsed=time-step.observed,instant=['passive','signal','route','class'].includes(kind),stable=step.stable>=1;
    if(instant||elapsed>=step.min&&stable&&(kind!=='older'||after.counts.posts>step.before.counts.posts)){
     let result='PASS',why='observed';
     if(step.manual){result='NEEDS_EVIDENCE';why='manual-outcome-unverified'}
     else if(kind==='passive'){
      if(spec[0]==='initials'&&(after.counts.selected!==1||after.counts.badge!==1)){result=after.counts.selected>1||after.counts.badge>1?'AMBIGUOUS':'SELECTOR_MISMATCH';why='selector-coverage'}
      else if(spec[0]==='feed'&&(!after.counts.feed||!after.counts.posts)){result='SELECTOR_MISMATCH';why='selector-coverage'}
      else if(spec[0]==='thread-structure'){result='PARTIAL';why='structure-only'}
     }else if(kind==='older'&&after.counts.posts<=step.before.counts.posts){result='PARTIAL';why='no-post-growth'}
     else if(kind==='signal'){
      if(step.metric.result!=='ok'){result=step.metric.result==='ambiguous'?'AMBIGUOUS':'FAIL';why=step.metric.result||'unverified'}
      else if(spec[3]==='preview'&&!step.metric.eligible){result='PARTIAL';why='no-eligible-posts'}
      else if(spec[3]==='duplicate'&&!step.metric.duplicates){result='NEEDS_EVIDENCE';why='no-duplicate-observed'}
     }else if(kind==='thread'||kind==='menu'||kind==='context'){result='PARTIAL';why='context-recognition-only'}
     complete(result,why,after,step.metric);return
    }
    if(elapsed>=step.deadline){complete(kind==='older'&&after.counts.posts<=step.before.counts.posts?'NO_CHANGE':'TIMEOUT','settlement-deadline',after,step.metric);return}
   }
  }
  paint()
 }
 function exportEvidence(){
  recheck();if(!session||!exportAllowed())return;
  const manifest={schemaVersion:2,profile:session.profile,suite:session.suite,planned:session.original.length,completed:rows.length,retryAttempts:rows.filter(x=>x.attempt>1).length,status:session.endReason||phase,durationMs:Math.min(1800000,Math.round((session.end??now())-session.start)),limitations:['manual-provider-actions','structural-observation-only','document-local','native-acceptance-separate']};
  const files={'manifest.json':JSON.stringify(manifest),'diagnostics.json':JSON.stringify(diagnostics()),'tests.json':JSON.stringify(rows.map(({before,after,...x})=>x)),'discovery.json':JSON.stringify(rows.map(x=>({step:x.step,before:x.before,after:x.after}))),'anomalies.json':JSON.stringify(rows.filter(x=>x.outcome!=='PASS').map(x=>({step:x.step,test:x.test,outcome:x.outcome,reason:x.reason}))),'requests.json':JSON.stringify(evidenceRequests()),'structures.json':JSON.stringify(structures),'summary.txt':rows.map(x=>x.step+' '+x.test+' '+x.outcome+' '+x.reason).join('\n')};
  if(Object.values(files).reduce((n,x)=>n+enc.encode(x).length,0)+4096>limitBytes){phase='Evidence budget reached';paint();return}
  saveZip(files)
 }
 paint();return Object.freeze({sync,signal,purge,budget});
};
