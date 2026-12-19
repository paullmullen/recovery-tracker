export const canonical=v=>JSON.stringify(v,(_k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
const equal=(a,b)=>canonical(a)===canonical(b);
const conflict=()=>{const e=new Error('Concurrent update');e.code='recovery/conflict';throw e};
const key=e=>e.type==='water'?'water':e.itemId;
export function mergeWrite(base,proposed,current){
 if(equal(base,current))return proposed;
 if(!base||!proposed||!current)conflict();
 const {logs:before,...oldPlan}=base,{logs:after,...newPlan}=proposed;
 if(!Array.isArray(before)||!Array.isArray(after)||!Array.isArray(current.logs))conflict();
 const {logs:remoteLogs,...remotePlan}=current;
 // A plan-only edit must not overwrite occurrences recorded on another device.
 if(equal(before,after)){
  if(!equal(oldPlan,remotePlan)&&!equal(newPlan,remotePlan))conflict();
  return {...newPlan,logs:remoteLogs};
 }
 // Corrections and mixed edits still require a fresh baseline.
 if(!equal(oldPlan,newPlan)||after.length<=before.length||!equal(after.slice(0,before.length),before))conflict();
 const additions=after.slice(before.length);
 const ids=new Set(current.logs.map(e=>e.id)),merged=[...current.logs];
 for(const entry of additions){
  if(!entry.id||!key(entry))conflict();
  if(ids.has(entry.id)){if(!equal(current.logs.find(e=>e.id===entry.id),entry))conflict();continue}
  // Preserve strict same-medication conflict protection; repeatable activity
  // and liquid records can be appended without losing either occurrence.
  if(entry.type==='medication'&&!equal(before.filter(e=>key(e)===key(entry)),current.logs.filter(e=>key(e)===key(entry))))conflict();
  if(entry.type!=='water'){
   const oldItem=base.items.find(i=>i.id===entry.itemId),newItem=current.items.find(i=>i.id===entry.itemId);
   if(!oldItem||!newItem||newItem.archived||!equal(oldItem,newItem))conflict();
  }
  merged.push(entry);ids.add(entry.id);
 }
 return {...current,logs:merged};
}
