import {createStore} from "./store.js";
import {changeStatus} from "./model.js";
import {renderSections} from "./sections.js";
import {renderSettings} from "./settings.js";
import {initNavigation} from "./navigation.js";
const store=createStore(),notice=document.getElementById("notice");let message="",updateNavigation=()=>{};
function notify(text=""){message=text;notice.textContent=[store.warning,message].filter(Boolean).join(" · ");notice.hidden=!notice.textContent}
function render(settingsToo=false){const active=document.activeElement?.dataset?.focus,scroll=window.scrollY;document.documentElement.dataset.theme=store.theme;renderSections(store.workspace,change);if(settingsToo)renderSettings(store,render,notify);if(active){const e=[...document.querySelectorAll("[data-focus]")].find(x=>x.dataset.focus===active);e?.focus({preventScroll:true})}window.scrollTo({top:scroll,behavior:"instant"});notify(message);updateNavigation()}
function change(id,state){const t=store.workspace.tasks.find(x=>x.id===id);let reason;
 try{if(state==="done"&&t.requiresAssistance&&!confirm("Confirm this move was completed safely with suitable adult assistance.")){render();return}if(state==="deferred"){if(t.module==="M2"&&t.requiresAssistance&&confirm("Defer to a separate assisted move?"))reason="Assisted move scheduled separately";else reason=prompt("Reason for deferral:");if(!reason?.trim()){render();return}}store.save(changeStatus(store.workspace,id,state,reason));message="";render()}catch(e){notify(e.message);render()}}
render(true);updateNavigation=initNavigation();if(location.hash){const target=document.getElementById(location.hash.slice(1));if(target)requestAnimationFrame(()=>target.scrollIntoView())}
