// Native anchors own history; only explicit navigation opts into smooth scrolling.
export function initNavigation(){
 const links=[...document.querySelectorAll(".nav a,.settings-link")],sections=[...document.querySelectorAll("main section")].filter(s=>links.some(a=>a.hash==="#"+s.id)),html=document.documentElement;
 let pending=false,target=null,timer;
 function active(id){for(const a of links){if(a.hash==="#"+id)a.setAttribute("aria-current","location");else a.removeAttribute("aria-current")}}
 function update(){pending=false;if(target){active(target.id);return}const threshold=document.querySelector(".top").getBoundingClientRect().bottom+Math.min(120,innerHeight*.18);let current=sections[0];for(const s of sections)if(s.getBoundingClientRect().top<=threshold)current=s;if(innerHeight+scrollY>=html.scrollHeight-5)current=sections.at(-1);active(current.id)}
 function schedule(){if(!pending){pending=true;requestAnimationFrame(update)}}
 function finish(){clearTimeout(timer);target=null;html.classList.remove("nav-motion");schedule()}
 for(const a of links)a.addEventListener("click",e=>{if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;finish();target=document.getElementById(a.hash.slice(1));active(target.id);if(!matchMedia("(prefers-reduced-motion: reduce)").matches)html.classList.add("nav-motion");timer=setTimeout(finish,1200)});
 window.addEventListener("scroll",schedule,{passive:true});window.addEventListener("resize",schedule);
 window.addEventListener("scrollend",finish);window.addEventListener("popstate",()=>{if(!target||location.hash!=="#"+target.id)finish()});window.addEventListener("hashchange",schedule);
 for(const event of ["wheel","touchstart","pointerdown","keydown"])window.addEventListener(event,()=>{if(target)finish()},{passive:true});
 schedule();return schedule
}
