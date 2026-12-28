// Only validated, named outgoing edges qualify for recommendations.
// Support routes may inform convenience, never the displayed trail count.
const publicTrail=t=>t&&!t.partial&&!t.restricted
const planned=t=>publicTrail(t)&&['Open','Scheduled'].includes(t.status)
const usable=({record,via})=>planned(record)&&(!via||planned(via))
export function hasHours(l){
 const valid=s=>typeof s==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s)
 return valid(l?.start)&&valid(l?.end)&&l.start<l.end
}
export function plannedOut(link){
 return [...new Map(link.out.filter(usable).map(({record:t})=>[t.name,{name:t.name,level:t.level}])).values()]
}
export function scheduleFit(data,validation,levels,minimum,date){
 const {links,trails,lifts}=validation
 const records=[...trails.values()]
 if(lifts.length!==data.lifts.length||records.length<minimum||!records.every(Boolean))return null
 const support=new Map()
 let scheduled=0
 for(const l of data.lifts){
  if(l.role==='transport')continue
  const link=links.get(l.id),lift=link.lift
  if(!lift||!['Scheduled','Closed','Open','Scenic Only'].includes(lift.status))return null
  if(lift.status==='Scenic Only')continue
  const runs=lift.status!=='Closed'
  if(runs&&!hasHours(lift))return null
  if(runs)scheduled++
  for(const edge of [...link.out,...link.support].filter(usable)){
   if(!support.has(edge.record))support.set(edge.record,new Map())
   support.get(edge.record).set(l.id,runs?'Scheduled':'Closed')
  }
 }
 if(!scheduled)return null
 const counts=levels.map(k=>{
  const group=records.filter(t=>t.level===k&&publicTrail(t))
  const available=group.filter(planned)
  const relevant=new Map()
  for(const t of available)for(const [id,status] of support.get(t)||[])relevant.set(id,status)
  return {k,total:group.length,n:available.length,
   pending:group.some(t=>!['Scheduled','Closed','Open'].includes(t.status)),
   lifts:available.every(t=>support.has(t))?relevant:null}
 })
 return {date,scheduled:true,counts}
}

const order=['Open','Scheduled','On hold','Delayed','Unknown','Scenic Only','Closed']
export function priority(row,chosen){
 const {l,status,outgoing,planned=[]}=row
 const matches=(status==='Scheduled'?planned:outgoing.open).filter(t=>chosen.has(t.level))
 const n=l.role==='transport'?0:matches.length
 const recommended=n>0&&['Open','Scheduled'].includes(status)
 const index=order.indexOf(status)
 // Status takes precedence, then distinct selected trails. No ingress requirement.
 return {rank:(index<0?order.length:index)*10000-n,n,recommended}
}
