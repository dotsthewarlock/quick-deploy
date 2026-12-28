import {hasHours} from './decision.mjs?v=175'

// Provisional influence on the terrain penalty, not an opening probability.
export function influence(days){
 if(!Number.isInteger(days)||days<0)return 0
 return days===0?1:days===1?.8:days<=3?.6:days<=7?.3:days<=14?.1:0
}
const recent=(time,now,minutes)=>Number.isFinite(time)&&time<=now+60000&&now-time<=minutes*60000

// Only an explicit resort/date match is authoritative. Weekdays and prose
// never imply a future operating plan. Reject conflicting records.
export function datedPlan(data,feed,date,now){
 if(!data||data.resort!==feed?.resort||feed.retrievedOnly||!recent(feed.checked,now,10)||
    !Array.isArray(feed.schedules))return null
 const matches=feed.schedules.filter(p=>p?.resort===data.resort&&p.date===date&&
  p.confirmed===true&&!p.retrievedOnly&&recent(p.checked,now,10))
 return matches.length===1?matches[0]:null
}

export function project(data,feed,state,target,days,confirmed,lesson,now=Date.now()){
 if(days<=0)return confirmed
 if(!state?.valid||!data||feed?.resort!==data.resort||!recent(feed.checked,now,10)||feed.retrievedOnly)return null
 const p=datedPlan(data,feed,target,now)
 if(p){
  const ops=p.operations
  const restricted={scheduled:true,date:target}
  if(ops?.status==='Closed')return {...restricted,closed:true,notice:'Confirmed mountain closure'}
  const hours=hasHours(ops)
  if(hours&&hasHours(lesson)&&(lesson.end<=ops.start||lesson.start>=ops.end))
   return {...restricted,closed:true,notice:'Outside confirmed operating hours'}
  const reduced=ops?.status==='Reduced'
  const notice=[reduced?'Reduced operations':'',hours?ops.start+'–'+ops.end+' local':''].filter(Boolean).join(' · ')
  if(confirmed?.scheduled&&confirmed.date===target)return {...confirmed,notice}
  // A partial restriction is worth showing, but cannot establish a denominator.
  const cuts=['lifts','trails'].flatMap(k=>{
   if(!Array.isArray(p[k]))return []
   const n=p[k].filter(x=>x?.status==='Closed'&&typeof x.name==='string'&&x.name.trim()).length
   return n?[n+' '+k+' closed']:[]
  })
  return {...restricted,notice:[notice,...cuts].filter(Boolean).join(' · ')||'Incomplete schedule'}
 }
 if(!influence(days)||state.night||state.pre||!state.liftFresh||!state.trailFresh||
    !recent(feed.liftTime,now,120)||!recent(feed.trailTime,now,120)||
    !state.terrain?.counts||state.terrain.closed||state.terrain.scheduled)return null
 return {date:target,estimated:true,counts:state.terrain.counts,sourceTime:Math.min(feed.liftTime,feed.trailTime)}
}

export function futureScore(q,row,view,selection,fitFor,round){
 const dated=view?.date===row.date
 const scheduled=dated&&view.scheduled===true
 const notice=scheduled&&view.notice?view.notice+' · ':''
 const blocked=reason=>({...q,blocked:true,value:null,kind:'missing',mode:'Scheduled',reason})
 if(scheduled&&view.closed)return blocked(view.notice||'Confirmed closure')
 const fraction=scheduled?1:dated&&view.estimated?influence(row.days):0
 const fit=fraction&&view.counts?fitFor(view,selection):null
 if(scheduled&&fit?.blocked)return blocked(notice+fit.note)
 if(!Number.isFinite(q.value))return notice?{...q,reason:notice+'Outlook unavailable'}:q
 const fallback={...q,mode:q.kind==='forecast'?'Weather only':undefined,
  reason:notice+(scheduled?'Insufficient scheduled terrain data':row.days>14?'Beyond terrain estimate window':'No reliable terrain estimate')}
 if(!fit||(!fit.blocked&&!Number.isFinite(fit.factor)))return fallback
 // No selected trails open today is a decaying signal, never a future veto.
 const factor=fit.blocked?0:fit.factor
 const value=q.value*(1-fraction*(1-factor))
 const delta=Number(round(q.value))-Number(round(value))
 const detail=scheduled?'Scheduled':('Estimated · '+Math.round(fraction*100)+'% terrain influence')
 return {...q,value,mode:scheduled?fit.mode:'Estimated',adjusted:delta>0,
  reason:notice+detail+' · '+fit.note+' · Base '+round(q.value)+(delta?' − '+delta:' · No rounded penalty')}
}

// Provider facts only. These fields never enter the score calculation.
export function conditions(feed,state){
 if(!state?.valid||!feed||(!state.trailFresh&&!feed.retrievedOnly))return ''
 const facts=[]
 for(const key of ['groomed','snowmaking']){
  const n=feed.context?.[key]
  if(Number.isInteger(n)&&n>0&&n<=1000)facts.push((key==='groomed'?'Groomed':'Snowmaking')+' · '+n+' trails')
 }
 return facts.length?(feed.retrievedOnly?'Map report · ':'Today · ')+facts.join(' · '):''
}
