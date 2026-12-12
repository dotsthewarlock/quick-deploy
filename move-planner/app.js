import {createStore} from "./store.js";
import {changeStatus} from "./model.js";
import {renderSections} from "./sections.js";
import {renderSettings} from "./settings.js";
import {initNavigation} from "./navigation.js";
import {initIcons} from "./visuals.js";
const store=createStore(),notice=document.getElementById("notice"),warning=document.getElementById("storage-warning"),version=document.getElementById("version-label");
const reduced=matchMedia("(prefers-reduced-motion: reduce)");let updateNavigation=()=>{},noticeTimer,exitTimer;
function motion(token){const style=getComputedStyle(document.documentElement);return {duration:parseFloat(style.getPropertyValue(token))||0,easing:style.getPropertyValue("--ease").trim()}}
function syncWarning(){const text=store.warning;warning.textContent=text;warning.hidden=!text;version.textContent=text?"Storage warning · see Settings":"Visual companion · V0.2.1";version.classList.toggle("warn",!!text);const w=document.getElementById("settings-warning");if(w){w.textContent=text;w.hidden=!text}}
function notify(text=""){syncWarning();clearTimeout(noticeTimer);clearTimeout(exitTimer);notice.classList.remove("leaving");if(!text){notice.hidden=true;notice.textContent="";return}notice.hidden=false;notice.textContent=text;noticeTimer=setTimeout(()=>{notice.classList.add("leaving");exitTimer=setTimeout(()=>{notice.hidden=true;notice.textContent=""},reduced.matches?0:motion("--motion-medium").duration)},4500)}
const find=(attr,key)=>[...document.querySelectorAll("[data-"+attr+"]")].find(e=>e.dataset[attr]===key);
function context(){
 const focus=document.activeElement?.dataset?.focus,open=new Set([...document.querySelectorAll("details[open][data-disclosure]")].map(e=>e.dataset.disclosure)),scroll=scrollY,top=document.querySelector(".top").getBoundingClientRect().bottom;
 const candidates=[...document.querySelectorAll("[data-task],main section")];let anchor=candidates.find(e=>e.dataset.task&&e.getBoundingClientRect().bottom>top&&e.getBoundingClientRect().top<innerHeight-72);const active=document.activeElement?.closest?.("[data-task]");if(active&&active.getBoundingClientRect().top<innerHeight-72&&active.getBoundingClientRect().bottom>top)anchor=active;if(!anchor)anchor=candidates.filter(e=>e.id&&e.getBoundingClientRect().top<=top+24).at(-1);
 const fill=document.querySelector(".session-progress span");return {focus,open,scroll,anchor:anchor?.dataset.task||anchor?.id,task:!!anchor?.dataset.task,offset:anchor?.getBoundingClientRect().top,progress:fill?getComputedStyle(fill).transform:null}
}
function render(settingsToo=false,changedId=null){
 const c=context();document.documentElement.dataset.theme=store.theme;renderSections(store.workspace,change,c.open);if(settingsToo)renderSettings(store,render,notify);syncWarning();
 // Commit semantic value immediately; animate only the visual fill from its former state.
 const fill=document.querySelector(".session-progress span");if(changedId&&fill&&c.progress&&!reduced.matches)fill.animate([{transform:c.progress},{transform:fill.style.transform}],motion("--motion-long"));
 if(c.focus){const e=find("focus",c.focus);if(e&&!e.disabled)e.focus({preventScroll:true});else if(e){e.closest("[data-task]")?.querySelector("summary")?.focus({preventScroll:true})}}
 const anchor=c.task?find("task",c.anchor):document.getElementById(c.anchor||"");const next=anchor&&Number.isFinite(c.offset)?scrollY+anchor.getBoundingClientRect().top-c.offset:c.scroll;window.scrollTo({top:Math.max(0,next),behavior:"instant"});
 if(changedId){const row=find("task",changedId);if(row&&!reduced.matches)row.animate([{backgroundColor:getComputedStyle(document.documentElement).getPropertyValue("--container").trim()},{backgroundColor:"transparent"}],motion("--motion-feedback"))}
 updateNavigation()
}
function change(id,state){const t=store.workspace.tasks.find(x=>x.id===id);let reason;
 try{if(state==="done"&&t.requiresAssistance&&!confirm("Confirm this move was completed safely with suitable adult assistance.")){render();return}if(state==="deferred"){if(t.module==="M2"&&t.requiresAssistance&&confirm("Defer to a separate assisted move?"))reason="Assisted move scheduled separately";else reason=prompt("Reason for deferral:");if(!reason?.trim()){render();return}}store.save(changeStatus(store.workspace,id,state,reason));render(false,id);if(state==="deferred")notify("Task deferred.");else notify("")}catch(e){render();notify(e.message)}}
initIcons();render(true);updateNavigation=initNavigation();if(location.hash){const target=document.getElementById(location.hash.slice(1));if(target)requestAnimationFrame(()=>target.scrollIntoView({behavior:"instant"}))}
