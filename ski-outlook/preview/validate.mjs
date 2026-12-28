import {registry} from './connections.mjs?v=174'

const key=s=>String(s??"").normalize('NFC').trim().replace(/[’‘]/g,"'").replace(/\s+/g,' ').toLowerCase()
function unique(rows,identify){
 const map=new Map()
 for(const row of rows){
  const id=identify(row)
  map.set(id,map.has(id)?null:row)
 }
 return map
}

// Shared by the report model and offline audit. Never fall back from a changed ID to a name.
export function validate(data,feed,entry=registry[data.resort]){
 const issues=[],links=new Map()
 const ok=feed?.resort===data.resort
 const records=ok&&Array.isArray(feed.lifts)?feed.lifts:[]
 const lifts=records.filter(l=>!entry?.excludedLifts?.some(([id,name])=>l.id===id&&l.name===name))
 const byName=unique(lifts,r=>key(r.name))
 const byID=unique(lifts.filter(l=>l.id!=null),l=>l.id)
 const trails=unique(ok&&!feed.retrievedOnly&&Array.isArray(feed.trails)?feed.trails:[],r=>r.id??key(r.name))
 const inventory=unique(data.lifts,l=>l.id)
 if(!entry?.map||!entry.reviewed)throw Error('Missing resort evidence: '+data.resort)
 for(const id of Object.keys(entry.lifts))if(!inventory.get(id))issues.push('Unknown or duplicate lift '+id)
 for(const l of data.lifts){
  const row=entry.lifts[l.id]
  const names=new Set([l.name,...l.aliases].map(key))
  const matches=[...names].filter(n=>byName.has(n))
  const lift=matches.length===1?byName.get(matches[0]):null
  const id=l.sourceId??row?.id
  const identified=lift&&inventory.get(l.id)&&row&&row.name===l.name&&row.identity!=='unresolved'&&
   (row.id??null)===(id??null)&&
   (lift.id==null? id==null||feed.retrievedOnly : byID.get(lift.id)===lift&&(lift.id===id))
  const link={lift:identified?lift:null,out:[],in:[],support:[]}
  links.set(l.id,link)
  const issue=msg=>issues.push(l.name+' / '+msg)
  if(!identified){issue('missing or conflicting lift');continue}
  if(l.role==='transport'||feed.retrievedOnly)continue
  if((row.id??null)!==(lift.id??null)){
   issue('registry identity or role conflict');continue
  }
  const resolve=ref=>{
   const [id,name]=Array.isArray(ref)?ref:[key(ref),ref]
   const record=trails.get(id)
   if(!record||key(record.name)!==key(name)){issue('unmatched '+name);return null}
   return record
  }
  for(const dir of ['in','out']){
   if(row[dir]?.state!=='verified')continue
   for(const e of row[dir].edges){
    if(e.state!=='verified'||!e.evidence||e.physicalOnly||!['direct','connector'].includes(e.kind)||!e.trail)continue
    const record=resolve(e.trail)
    const via=e.via?resolve(e.via):null
    if(!record||(e.via&&!via))continue
    if(link[dir].some(x=>x.record===record)){issue('duplicate '+dir+' '+record.name);continue}
    link[dir].push({record,via})
   }
  }
  // Support-only routes inform terrain fit, never the direct trail display.
  for(const ref of row.support??[]){
   const record=resolve(ref)
   const via=row.via?resolve(row.via):null
   if(!record||(row.via&&!link.out.some(e=>e.record===via)))continue
   if([...link.out,...link.support].some(x=>x.record===record)){issue('duplicate support');continue}
   link.support.push({record,via})
  }
 }
 const matched=new Set([...links.values()].map(link=>link.lift))
 for(const lift of lifts)if(!matched.has(lift))issues.push('Unmatched feed lift '+lift.name)
 return {links,trails,issues,lifts}
}
