// Contract 1. Reported cm, modeled hourly °C / mm / cm. null always means unknown.
const H=3600000
const num=(n,max,min=0)=>Number.isFinite(n)&&n>=min&&n<=max?n:null
export const current=(t,now,age)=>Number.isFinite(t)&&t<=now+60000&&now-t<=age*H
export function snowReport(raw,id,now){
 if(!raw||raw.id!==id||raw.kind!=='snow'||raw.unavailable||!raw.values||
    !current(raw.checked,now,2)||!current(raw.time,now,24)||raw.time>raw.checked+60000)return null
 const {base,snow24,snow48,snow7}=raw.values
 const totals=[num(snow24,300),num(snow48,500),num(snow7,1000)]
 const known=totals.filter(x=>x!=null)
 const conflict=known.some((x,i)=>i&&x<known[i-1])
 const surface=typeof raw.surface==='string'?raw.surface.trim().toLowerCase():''
 return {version:1,source:'resort',observedAt:raw.time,checkedAt:raw.checked,unit:'cm',
  base:num(base,1500),totals:conflict?[null,null,null]:totals,conflict,
  surface:/^(wet snow|wet granular|slush|icy|ice|frozen granular|hard packed|packed powder|powder|machine groomed|spring snow)$/.test(surface)?surface:null}
}

// Snowfall windows overlap. Split at available boundaries, weighting each cm once.
export function recentSnow(totals){
 let previous=null,sum=0
 for(const [i,total] of totals.entries()){
  if(total==null)continue
  sum+=(total-(previous??0))*[1,.5,.12][i]
  previous=total
 }
 return previous==null?null:sum
}

// End-of-hour precipitation belongs to the preceding interval. Never splice
// forecast accumulations into observed resort totals.
export function history(w,anchor,now,zone,wetBulb,stop){
 if(!w||!current(w.received,now,12)||!w.members?.[0]||!Number.isFinite(anchor))return null
 const [temps,rh,snow,rain]=w.members[0]
 const end=w.t.findLastIndex(t=>t*1000<=anchor)
 if(end<24)return null
 const clock=new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',hourCycle:'h23'})
 let thaw=0,water=0,freeze=0,making=0,humid=0,ice=false,wet=false,count=0,forecast=0
 const totals=[0,0,0],projectedSnow=[0,0,0]
 let projectedThaw=0,projectedRain=0
 // Use a contiguous suffix. A gap truncates history instead of silently filling zero.
 let first=end
 while(first>0&&end-first<168){
  const i=first-1
  if(w.t[first]-w.t[i]!==3600||num(temps[i],55,-70)==null||num(rain[first],300)==null||num(snow[first],100)==null)break
  first--
 }
 if(end-first<24)return null
 for(let i=first;i<end;i++){
  const at=w.t[i]*1000,t=temps[i],age=end-i,mm=rain[i+1],cm=snow[i+1]
  count++
  const projected=at+H>now
  if(projected)forecast++
  for(const [j,limit] of [24,48,168].entries())if(age<=limit)(projected?projectedSnow:totals)[j]+=cm
  // Earlier days retain a declining share of cumulative exposure.
  const weight=age<=72?1:(169-age)/96
  if(projected){projectedThaw+=weight*Math.max(0,t);projectedRain+=weight*mm}
  else{thaw+=weight*Math.max(0,t);water+=weight*mm}
  if(age>72)continue
  if(mm>0||t>0)wet=true
  else if(wet&&t<0){ice=true}
  // Only subsequent cover clears the modeled refreeze flag.
  if(cm>=2&&t<=0){ice=false;wet=false}
  const hour=Number(clock.format(at))
  if(!projected&&age<=24&&(hour<8||hour>=18)){
   if(t<=0)freeze++
   if(num(rh[i],100)!=null){humid++;if(wetBulb(t,rh[i])<=-2.5)making++}
  }
 }
 // Remaining ski hours use forecast exposure only, never future snowfall as observed.
 let pendingThaw=0,pendingRain=0
 for(let i=end;i<w.t.length-1&&w.t[i]<stop;i++){
  if(num(temps[i],55,-70)==null||num(rain[i+1],300)==null)break
  pendingThaw+=Math.max(0,temps[i]);pendingRain+=rain[i+1]
 }
 return {version:1,pendingThaw:pendingThaw+projectedThaw,pendingRain:pendingRain+projectedRain,projectedThaw,projectedSnow,source:'weather model',checkedAt:w.received,end:w.t[end]*1000,
  hours:count-forecast,forecastHours:forecast,thaw,rain:water,freeze,refreeze:ice,
  possibleMaking:humid?making:null,totals:totals.map((x,i)=>count>=[24,48,168][i]?x+projectedSnow[i]:null)}
}

export function operations(feed,state,now){
 if(!state?.valid||!state.trailFresh||feed?.retrievedOnly||!current(feed?.checked,now,1/6)||
    !current(feed.trailTime,now,2))return null
 const lifts=state.liftFresh&&current(feed.liftTime,now,2)
 const ctx=feed.context||{}
 const n=key=>Number.isInteger(ctx[key])?num(ctx[key],1000):null
 return {source:'resort',version:1,observedAt:feed.trailTime,lifts,nextLifts:state.nextLifts,clock:state.clock,
  groomed:n('groomed'),making:n('snowmaking'),pre:state.pre,night:state.night,
  beforeHours:state.beforeHours,ended:state.afterHours||lifts&&feed.lifts.length>0&&feed.lifts.every(l=>l.status==='Open'&&l.end&&state.rows.some(r=>r.status==='Closed'&&r.l.name===l.name)),
  runs:state.pre&&state.plannedRuns?state.plannedRuns:state.openRuns,rows:lifts?state.rows:[],complete:!!state.terrain?.counts}
}
