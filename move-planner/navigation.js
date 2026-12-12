// Fragment links preserve native history. One visible compartment, independent scroll offsets.
const ids=["overview","plan","execute","inventory","roadmap","settings"],aliases={today:"overview",team:"plan",tasks:"execute",later:"roadmap"};
export function initNavigation(){
 const links=[...document.querySelectorAll(".nav a,.settings-link")],views=ids.map(id=>document.getElementById(id)),offsets=new Map();
 const reduced=matchMedia("(prefers-reduced-motion: reduce)");let current=null,animation=null;
 function route(){const raw=location.hash.slice(1),id=aliases[raw]||raw;return ids.includes(id)?id:"overview"}
 function show(){
  const id=route();if(current===id)return;
  if(current)offsets.set(current,scrollY);animation?.cancel();
  for(const view of views)view.hidden=view.id!==id;
  for(const a of links){if(a.hash==="#"+id)a.setAttribute("aria-current","location");else a.removeAttribute("aria-current")}
  const view=document.getElementById(id),heading=view.querySelector("h1,h2");
  document.querySelector(".skip").href="#"+id+"-title";
  current=id;window.scrollTo({top:offsets.get(id)||0,behavior:"instant"});
  if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true})}
  if(!reduced.matches)animation=view.animate([{opacity:.5,transform:"translateY(5px)"},{opacity:1,transform:"none"}],{duration:parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--motion-medium"))||200,easing:getComputedStyle(document.documentElement).getPropertyValue("--ease").trim()});
 }
 // Native hash changes create history entries; prevent fragment jump only via hidden destinations.
 // Capture old scroll before default fragment navigation (including keyboard activation).
 document.addEventListener("click",e=>{const a=e.target.closest?.('a[href^="#"]');if(!a||e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.altKey||e.shiftKey)return;const id=aliases[a.hash.slice(1)]||a.hash.slice(1);if(!ids.includes(id)||id===current)return;offsets.set(current,scrollY);e.preventDefault();location.hash=id;});
 window.addEventListener("hashchange",show);history.scrollRestoration="manual";show();
 return ()=>{const id=route();if(current!==id)show();else{const h=document.getElementById(id).querySelector("h1,h2");if(h)h.tabIndex=-1}};
}
