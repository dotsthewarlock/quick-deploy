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
