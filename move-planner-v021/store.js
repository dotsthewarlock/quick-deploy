import {KEY,starter,validate,parseImport} from "./model.js";
const PREF=KEY+".preferences";
export function createStore(){
 let value=starter(),warning="",protectedData=false,theme="system";
 try{const raw=localStorage.getItem(KEY);if(raw!==null)value=parseImport(raw)}catch(e){protectedData=true;warning="Saved data cannot be read. It has not been overwritten. Export a copy of the current session or explicitly replace the workspace."}
 try{const p=localStorage.getItem(PREF);if(["system","light","dark"].includes(p))theme=p}catch{}
 return {get workspace(){return value},get warning(){return warning},get theme(){return theme},
 save(next,{replace=false}={}){value=validate(next);if(protectedData&&!replace)return;try{localStorage.setItem(KEY,JSON.stringify(value));protectedData=false;warning=""}catch{warning="Local save failed. Export a backup before leaving."}},
 reset(){try{localStorage.removeItem(KEY);protectedData=false;warning=""}catch{warning="Local reset failed; previous saved data may remain."}value=starter()},
 setTheme(next){if(!["system","light","dark"].includes(next))return;theme=next;try{localStorage.setItem(PREF,next)}catch{warning="Appearance preference could not be saved."}},
 export(){const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download="move-planner-v021-workspace.json";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}};
}