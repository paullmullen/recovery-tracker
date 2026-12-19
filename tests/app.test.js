const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const handlers={};
const app={innerHTML:'',addEventListener:(type,fn)=>handlers[type]=fn};
const dom={};const ctx={document:{querySelector:s=>s==='#app'?app:dom[s]||null},window:{},setInterval:()=>{},structuredClone,crypto:require('node:crypto').webcrypto,RecoveryTiming:require('../public/timing'),FormData:class{constructor(f){this.f=f}get(k){return this.f.values[k]}},alert:msg=>{throw Error(msg)},confirm:()=>true,console};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync('public/app.js','utf8'),ctx);
(async()=>{
 let stored=null;
 await ctx.window.connectRecoveryCloud({load:async()=>null,save:async value=>{stored=value;return structuredClone(value)},watch:()=>{}});
 assert.match(app.innerHTML,/Create recovery plan/);
 handlers.submit({preventDefault(){},target:{id:'setup',values:{name:'Test plan'}}});
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(stored.name,'Test plan');
 assert.match(app.innerHTML,/Test plan/);
 assert.match(app.innerHTML,/Shared plan synced/);
 handlers.click({target:{closest:()=>({id:'toggleEditor',dataset:{}})}});
 assert.match(app.innerHTML,/X times per day/);
 assert.match(app.innerHTML,/As needed/);
 assert.match(app.innerHTML,/06:00/);
 const submit=async(id,values)=>{handlers.submit({preventDefault(){},target:{id,values}});await new Promise(resolve=>setImmediate(resolve))};
 await submit('wakeForm',{wakeStart:'07:00',wakeEnd:'21:00'});
 assert.equal(stored.wakeStart,'07:00');
 await submit('itemForm',{name:'Test daily activity',frequency:'daily',type:'activity',dailyCount:'3',dose:'',notes:''});
 assert.equal(stored.items[0].dailyCount,3);
 assert.match(app.innerHTML,/0 of 3 completed today/);
 await submit('itemForm',{name:'Test PRN activity',frequency:'asNeeded',type:'activity',interval:'',dose:'',notes:''});
 assert.equal(stored.items[1].intervalMinutes,null);
 assert.match(app.innerHTML,/Recorded today: 0/);
 const at=new Date(Date.now()-60000).toISOString();
 await submit('logForm',{item:stored.items[0].id,at});
 assert.equal(stored.logs.length,1);
 assert.match(app.innerHTML,/1 of 3 completed today/);
 await submit('logForm',{item:stored.items[1].id,at});
 assert.equal(stored.logs.length,2);
 assert.match(app.innerHTML,/Recorded today: 1/);
 assert.match(app.innerHTML,/As needed - recorded/);
 handlers.click({target:{closest:()=>({id:'closeEditor',dataset:{}})}});
 assert.match(app.innerHTML,/Activity log/);
 assert.match(app.innerHTML,/1 of 3 completed today/);
 const form={elements:{item:{value:'',disabled:false},at:{value:'',disabled:false}}};
 Object.assign(dom,{'#logDialog':{querySelector:()=>form,showModal(){},close(){}},'#logForm':form,'#logChoice':{},'#logTitle':{},'#logDetail':{},'#logSubmit':{},'#logError':{}});
 const first=stored.items[0],second=stored.items[1];
 // Click second card then deliberately submit an incorrect dropdown value.
 handlers.click({target:{closest:()=>({dataset:{log:second.id}})}});
 assert.equal(form.elements.item.disabled,true);
 assert.equal(form.elements.item.required,false);
 assert.doesNotMatch(app.innerHTML, /<select name="item" required>/);
 assert.equal(dom['#logTitle'].textContent,'Record '+second.name);
 await submit('logForm',{item:first.id,at});
 assert.equal(stored.logs[2].itemId,second.id);
 assert.equal(stored.logs[2].name,second.name);
 assert.equal(stored.logs.length,3);
 // Correct the first record without changing the timestamp or adding a new entry.
 const original=stored.logs[0];
 handlers.click({target:{closest:()=>({dataset:{correct:original.id}})}});
 assert.equal(form.elements.item.value,'');
 assert.equal(form.elements.at.disabled,true);
 assert.equal(form.elements.at.required,false);
 await submit('logForm',{item:second.id,at});
 assert.equal(stored.logs.length,3);
 assert.equal(stored.logs[0].itemId,second.id);
 assert.equal(stored.logs[0].at,original.at);
 assert.equal(stored.logs[0].corrections[0].itemId,first.id);
 assert.match(app.innerHTML,/0 of 3 completed today/);
 assert.match(app.innerHTML,/Recorded today: 3/);
 assert.match(app.innerHTML,/4.00 L personal target/);
 handlers.click({target:{closest:()=>({id:'recordWater',dataset:{}})}});
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(stored.logs.length,4);
 assert.equal(stored.logs[3].type,'water');
 assert.ok(Math.abs(stored.logs[3].volumeMl-354.88235475)<0.00001);
 assert.match(app.innerHTML,/0.35 L/);
 assert.match(app.innerHTML,/1 drink today/);
 assert.match(app.innerHTML,/Recorded today: 3/);
 handlers.click({target:{closest:()=>({id:'recordWater',dataset:{}})}});
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(stored.logs.length,5);
 assert.match(app.innerHTML,/0.71 L/);
 assert.match(app.innerHTML,/2 drinks today/);
 handlers.click({target:{closest:()=>({id:'recordWater6',dataset:{}})}});
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(stored.logs.length,6);
 assert.equal(stored.logs[5].volumeOz,6);
 assert.ok(Math.abs(stored.logs[5].volumeMl-177.441177375)<0.00001);
 assert.match(app.innerHTML,/0.89 L/);
 assert.match(app.innerHTML,/3 drinks today/);
 assert.match(app.innerHTML,/6 US fl oz/);
 handlers.click({target:{closest:()=>({id:'toggleEditor',dataset:{}})}});
 assert.match(app.innerHTML,/Daily liquid intake goal/);
 await submit('waterGoalForm',{waterGoal:'3.5'});
 assert.equal(stored.waterTargetMl,3500);
 assert.match(app.innerHTML,/3.50 L personal target/);
 assert.match(app.innerHTML,/0.89 L/);
 const cardId=stored.items[0].id;
 assert.match(app.innerHTML,new RegExp('data-expand="'+cardId+'" aria-expanded="false"'));
 assert.match(app.innerHTML,/3 times\/day/);
 dom['#dashboard']={innerHTML:''};
 handlers.click({target:{closest:()=>({dataset:{expand:cardId}})}});
 assert.match(dom['#dashboard'].innerHTML,new RegExp('data-expand="'+cardId+'" aria-expanded="true"'));
 await submit('waterGoalForm',{waterGoal:'3.5'});
 assert.match(app.innerHTML,new RegExp('data-expand="'+cardId+'" aria-expanded="true"'));
 handlers.click({target:{closest:()=>({dataset:{expand:cardId}})}});
 assert.match(dom['#dashboard'].innerHTML,new RegExp('data-expand="'+cardId+'" aria-expanded="false"'));
 assert.match(dom['#dashboard'].innerHTML,/data-log=/);
 assert.match(app.innerHTML,/data-expand="__liquids__" aria-expanded="false"/);
 handlers.click({target:{closest:()=>({dataset:{expand:'__liquids__'}})}});
 assert.match(dom['#dashboard'].innerHTML,/data-expand="__liquids__" aria-expanded="true"/);
 assert.match(dom['#dashboard'].innerHTML,/\+ 6 oz/);
 assert.match(dom['#dashboard'].innerHTML,/\+ 12 oz/);
 handlers.click({target:{closest:()=>({dataset:{expand:'__liquids__'}})}});
 assert.match(dom['#dashboard'].innerHTML,/data-expand="__liquids__" aria-expanded="false"/);
 handlers.click({target:{closest:()=>({id:'closeEditor',dataset:{}})}});
 assert.match(app.innerHTML,/class="log-day" data-log-day="[^"]+" open/);
 assert.match(app.innerHTML,/Today/);
 const history=[{id:'new',name:'New entry',type:'activity',at:new Date().toISOString()},{id:'old',name:'Older entry',type:'activity',at:new Date(Date.now()-48*3600000).toISOString()}];
 ctx.history=history;
 const grouped=vm.runInContext('activityLog(history)',ctx);
 assert.ok(grouped.indexOf('New entry')<grouped.indexOf('Older entry'));
 assert.equal((grouped.match(/class="log-day"/g)||[]).length,2);
 assert.equal((grouped.match(/data-log-day="[^"]+" open/g)||[]).length,1);
 const todayKey=grouped.match(/data-log-day="([^"]+)" open/)[1];
 handlers.toggle({target:{dataset:{logDay:todayKey},open:false}});
 assert.doesNotMatch(vm.runInContext('activityLog(history)',ctx),/data-log-day="[^"]+" open/);
 assert.match(grouped,/data-log-expand="new" aria-expanded="false"/);
 handlers.click({target:{closest:()=>({dataset:{logExpand:'new'}})}});
 assert.match(vm.runInContext('activityLog(history)',ctx),/data-log-expand="new" aria-expanded="true"/);
 handlers.click({target:{closest:()=>({dataset:{logExpand:'new'}})}});
 assert.match(vm.runInContext('activityLog(history)',ctx),/data-log-expand="new" aria-expanded="false"/);
 // Completed daily targets are grouped below due/upcoming cards, not lost.
 const fixture={name:'Groups',items:[
  {id:'done',name:'Done walk',type:'activity',frequency:'daily',dailyCount:1},
  {id:'due',name:'Due medication',type:'medication',frequency:'interval',intervalMinutes:60,mode:'required',firstAt:new Date(Date.now()-3600000).toISOString()},
  {id:'prn',name:'PRN medicine',type:'medication',frequency:'asNeeded',mode:'permitted'}
 ],logs:[{id:'done-log',itemId:'done',at:new Date().toISOString()}]};
 await ctx.window.connectRecoveryCloud({load:async()=>fixture,watch:()=>{}});
 assert.ok(app.innerHTML.indexOf('Due now')<app.innerHTML.indexOf('Upcoming / as needed'));
 assert.ok(app.innerHTML.indexOf('Upcoming / as needed')<app.innerHTML.indexOf('Completed today (1)'));
 assert.match(app.innerHTML,/id="completedCards" hidden/);
 assert.match(app.innerHTML,/✓ Done walk/);
 handlers.click({target:{closest:()=>({id:'toggleCompleted',dataset:{}})}});
 assert.match(dom['#dashboard'].innerHTML,/id="toggleCompleted"[^>]*aria-expanded="true"/);
 assert.doesNotMatch(dom['#dashboard'].innerHTML,/id="completedCards" hidden/);
 assert.match(dom['#dashboard'].innerHTML,/data-log="done"/);
 // Slow saves display optimistic counts and ignore repeat taps until confirmation.
 let pendingResolve,pendingValue,writeCount=0;
 const delayed={name:'Delayed',items:[{id:'med',name:'Medicine',type:'medication',frequency:'asNeeded',mode:'permitted'}],logs:[]};
 await ctx.window.connectRecoveryCloud({load:async()=>structuredClone(delayed),watch:()=>{},save:value=>{writeCount++;pendingValue=structuredClone(value);return new Promise(resolve=>{pendingResolve=resolve})}});
 const tap=id=>handlers.click({target:{closest:()=>({id,dataset:{}})}});
 tap('recordWater6');
 assert.match(app.innerHTML,/0.18 L/);
 assert.match(app.innerHTML,/Saving Liquids/);
 assert.match(app.innerHTML,/id="recordWater6" disabled/);
 tap('recordWater6');
 assert.equal(writeCount,1);
 assert.equal(pendingValue.logs.length,1);
 pendingResolve(pendingValue);await new Promise(resolve=>setImmediate(resolve));
 assert.doesNotMatch(app.innerHTML,/record-pending/);
 tap('recordWater6');
 assert.equal(writeCount,2);
 assert.equal(pendingValue.logs.length,2);
 pendingResolve(pendingValue);await new Promise(resolve=>setImmediate(resolve));
 const submitMed=()=>handlers.submit({preventDefault(){},target:{id:'logForm',values:{item:'med',at:new Date().toISOString()}}});
 submitMed();submitMed();
 assert.equal(writeCount,3);
 assert.match(app.innerHTML,/Saving Medicine/);
 assert.match(app.innerHTML,/Recorded today: 1/);
 assert.equal(pendingValue.logs.filter(e=>e.itemId==='med').length,1);
 pendingResolve(pendingValue);await new Promise(resolve=>setImmediate(resolve));
 assert.doesNotMatch(app.innerHTML,/record-pending/);
 // A lost acknowledgement after commit must reconcile by original record ID.
 let remote={name:'Reconcile',items:[],logs:[]},warnings=[];
 ctx.alert=message=>warnings.push(message);
 await ctx.window.connectRecoveryCloud({load:async()=>structuredClone(remote),watch:()=>{},save:async value=>{remote=structuredClone(value);throw Object.assign(new Error('Lost acknowledgement'),{code:'unavailable'})}});
 tap('recordWater');
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(remote.logs.length,1);
 assert.match(app.innerHTML,/0.35 L/);
 assert.equal(warnings.length,0);
 // An actual failed write restores the server data before warning.
 await ctx.window.connectRecoveryCloud({load:async()=>structuredClone(remote),watch:()=>{},save:async()=>{throw Object.assign(new Error('Offline'),{code:'unavailable'})}});
 tap('recordWater');
 await new Promise(resolve=>setImmediate(resolve));
 assert.match(app.innerHTML,/0.35 L/);
 assert.doesNotMatch(app.innerHTML,/0.71 L/);
 assert.match(warnings[0],/check the activity log before retrying/i);
 assert.doesNotMatch(app.innerHTML,/record-pending/);
 console.log('Compact cards, daily log groups and expandable log entry tests passed');
})().catch(e=>{console.error(e);process.exitCode=1});









