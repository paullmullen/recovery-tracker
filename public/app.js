'use strict';
const app=document.querySelector('#app');
const expandedCards=new Set(),logDayState=new Map(),expandedLogEntries=new Set();
let completedOpen=false, pendingRecord=null;
let data=null, editor=false, editing=null, cloud=null, syncStatus='Not connected', busy=false, recordingItem=null, correctingLog=null;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>crypto.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
const fmt=t=>new Intl.DateTimeFormat(undefined,{weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}).format(new Date(t));
const localValue=t=>{const d=new Date(t);return new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,16)};
async function save(record=null){
 busy=true;pendingRecord=record;syncStatus='Saving...';
 const proposed=structuredClone(data),adapter=cloud;
 if(record)render();else updateSync();
 let warning=null;
 try{data=await adapter.save(proposed);syncStatus='Shared plan synced';}
 catch(e){
  console.error('Recovery Tracker save failed:',e.code||e.name);
  try{
   data=await adapter.load();syncStatus='Shared plan synced';
   // An ambiguous network failure may occur after Firestore commits.
   // Match the original operation ID, never create a second occurrence.
   if(!record?.id||!data?.logs.some(entry=>entry.id===record.id)){
    warning=e.code==='recovery/conflict'?'Another device changed this item or the plan. The shared plan has been reloaded; check the activity log before retrying.':'Your change was not confirmed ('+(e.code||e.name)+'). The shared plan has been reloaded. Check the activity log before retrying.';
   }
  }catch{cloud=null;data=null;syncStatus='Disconnected';warning='Unable to confirm the save. Reconnect and check the activity log before retrying.';}
 }
 finally{busy=false;pendingRecord=null;render();}
 if(warning)alert(warning);
}
function updateSync(){const el=document.querySelector('#sync');if(el)el.textContent=syncStatus}
function recoveryWeekLabel(){
 const week=RecoveryTiming.recoveryWeek(data);
 return week!==null?'Post-surgical week '+week:RecoveryTiming.validDate(data.surgeryDate)?'Before surgery':'Set surgery date in protocol';
}
function statusText(item,s,now){
 if(item.frequency==='daily')return s.state==='unconfigured'?'Set daily target':s.count+' of '+s.target+' completed today'+(s.state==='complete'?' (target met)':'');
 if(item.frequency==='asNeeded'&&!item.intervalMinutes)return s.last?'As needed - recorded':'As needed';
 if(s.state==='unknown')return item.mode==='required'?'Set first due time':'No timing baseline recorded';
 if(s.state==='unconfigured')return 'Set frequency';
 if(s.state==='waiting')return (item.mode==='required'?'Due in ':'Permitted interval in ')+RecoveryTiming.remaining(s.next-now);
 return item.mode==='required'?'Due now':'Minimum interval elapsed';
}
function waterCard(){
 const w=RecoveryTiming.waterToday(data.logs,Date.now(),data);
 const scale=Math.max(w.target,w.ml),percent=100*w.ml/scale,target=100*w.target/scale,expanded=expandedCards.has('__liquids__');
 return '<article class="card water-card protocol-card '+(expanded?'expanded':'')+'"><button type="button" class="card-summary" data-expand="__liquids__" aria-expanded="'+expanded+'" aria-controls="detail-liquids"><span class="summary-text"><strong>Liquids</strong><small>Daily intake</small><span class="summary-timing green">'+(w.ml/1000).toFixed(2)+' / '+(w.target/1000).toFixed(2)+' L</span></span><span class="summary-chevron" aria-hidden="true">'+(expanded?'−':'+')+'</span></button><div class="card-details" id="detail-liquids"><span class="tag">Daily liquid intake</span><h3>Liquids</h3><div class="water-total">'+(w.ml/1000).toFixed(2)+' L <small> / '+(w.target/1000).toFixed(2)+' L personal target</small></div><div class="water-bar" role="img" aria-label="'+(w.ml/1000).toFixed(2)+' liters recorded, target '+(w.target/1000).toFixed(2)+' liters"><span class="water-fill" style="width:'+percent+'%"></span><span class="water-target" style="left:calc('+target+'% - 2px)"></span></div><small>'+w.count+' '+(w.count===1?'drink':'drinks')+' today</small><div class="row liquid-buttons"><button class="primary" id="recordWater6" '+(busy?'disabled':'')+'>'+(pendingRecord?.volumeOz===6?'Saving…':'+ 6 oz')+'</button><button class="primary" id="recordWater" '+(busy?'disabled':'')+'>'+(pendingRecord?.volumeOz===12?'Saving…':'+ 12 oz')+'</button></div><small>Tracking target only; follow your clinician’s fluid guidance.</small></div></article>';
}
function dashboard(){
 const now=Date.now(), items=data.items.filter(i=>!i.archived);
 const groups={due:[],upcoming:[],complete:[]};
 for(const i of items){
 const s=RecoveryTiming.status(i,data.logs,now,data),expanded=expandedCards.has(i.id);
 const group=i.frequency==='daily'&&s.state==='complete'?'complete':s.state==='due'?'due':'upcoming';
 const interval=i.frequency==='daily'?i.dailyCount+' times/day':i.frequency==='asNeeded'||i.mode==='permitted'?(i.intervalMinutes?'As needed · '+RecoveryTiming.remaining(i.intervalMinutes*60000)+' minimum':'As needed'):(i.intervalMinutes?'Every '+RecoveryTiming.remaining(i.intervalMinutes*60000):'Hourly');
 groups[group].push('<article class="card protocol-card '+(i.type==='medication'?'medication-card ':'activity-card ')+(expanded?'expanded ':'')+(s.state==='due'?'late':group==='complete'?' completed-card':'')+'"><button type="button" class="card-summary" data-expand="'+esc(i.id)+'" aria-expanded="'+expanded+'" aria-controls="detail-'+esc(i.id)+'"><span class="summary-text"><strong>'+(group==='complete'?'✓ ':'')+esc(i.name)+'</strong><small>'+esc(interval)+'</small><span class="summary-timing '+(s.state==='due'?'amber':'green')+'">'+esc(statusText(i,s,now))+'</span></span><span class="summary-chevron" aria-hidden="true">'+(expanded?'−':'+')+'</span></button><div class="card-details" id="detail-'+esc(i.id)+'"><span class="tag">'+esc(i.type)+' · '+esc(i.frequency==='daily'?'Daily target':i.frequency==='asNeeded'||i.mode==='permitted'?'As needed':'Hourly')+'</span><h3>'+esc(i.name)+'</h3><span class="muted">'+esc(i.dose||'')+'</span><small>'+esc(i.notes||'')+'</small><div class="time '+(s.state==='due'?'amber':'green')+'">'+esc(statusText(i,s,now))+'</div>'+(i.frequency==='daily'&&s.target?'<progress max="'+s.target+'" value="'+Math.min(s.count,s.target)+'"></progress>':'')+(i.frequency!=='daily'?'<small>Recorded today: '+(s.count||0)+(s.last?' · Last occurrence '+RecoveryTiming.remaining(now-Date.parse(s.last.at))+' ago':'')+'</small>':'')+'<small>'+ (s.next!==null?esc((i.frequency==='daily'?'Suggested reminder: ':i.mode==='required'?'Due: ':'Interval ends: ')+fmt(s.next)):'')+'</small><small>Last recorded: '+(s.last?esc(fmt(s.last.at)):'None')+'</small><button class="secondary" data-log="'+esc(i.id)+'" '+(busy?'disabled':'')+'>'+(pendingRecord?.itemId===i.id?'Saving…':'Record '+esc(i.name))+'</button></div></article>');
 }
 const section=(title,cards)=>cards.length?'<section class="dashboard-group"><h3>'+title+'</h3><div class="grid">'+cards.join('')+'</div></section>':'';
 return '<div class="dashboard-groups"><div class="grid">'+waterCard()+'</div>'+section('Due now',groups.due)+section('Upcoming / as needed',groups.upcoming)+(groups.complete.length?'<section class="dashboard-group completed-group"><button type="button" id="toggleCompleted" class="completed-toggle" aria-expanded="'+completedOpen+'" aria-controls="completedCards"><span>✓ Completed today ('+groups.complete.length+')</span><span aria-hidden="true">'+(completedOpen?'−':'+')+'</span></button><div class="grid" id="completedCards" '+(completedOpen?'':'hidden')+'>'+groups.complete.join('')+'</div></section>':'')+'</div>';
}
function editorHTML(){
 const i=data.items.find(i=>i.id===editing)||{}, freq=i.frequency||(i.mode==='permitted'?'asNeeded':'interval');
 return '<section class="section" id="protocolEditor"><div class="sectionhead"><h2>Protocol editor</h2><button id="closeEditor" class="secondary">Close</button></div><p class="muted">Enter the prescribed dose or activity and frequency from your discharge instructions.</p><form id="surgeryDateForm" class="formgrid editorrow"><label>Surgery date<input name="surgeryDate" type="date" value="'+esc(data.surgeryDate||'')+'"></label><button class="secondary">Save surgery date</button><p class="note span">Week 1 starts on the surgery date and each new week begins seven calendar days later. Leave blank if not applicable.</p></form><form id="wakeForm" class="formgrid editorrow"><label>Waking day starts<input name="wakeStart" type="time" required value="'+esc(data.wakeStart||'06:00')+'"></label><label>Waking day ends<input name="wakeEnd" type="time" required value="'+esc(data.wakeEnd||'22:00')+'"></label><p class="note span">For activity reminders only. Daily totals reset at midnight in Central time. Medication instructions take precedence.</p><button class="secondary">Save waking hours</button></form><form id="waterGoalForm" class="formgrid editorrow"><label>Daily liquid intake goal (liters)<input name="waterGoal" inputmode="decimal" type="number" min="0.1" step="0.1" required value="'+esc(RecoveryTiming.waterToday([],Date.now(),data).target/1000)+'"></label><button class="secondary">Save liquids goal</button><p class="note span">Personal tracking goal; follow your clinician’s fluid guidance.</p></form>'+data.items.filter(x=>!x.archived).map(x=>'<div class="editorrow row"><div style="flex:1"><strong>'+esc(x.name)+'</strong><br><small>'+esc(x.type)+' · '+esc(x.mode)+' · '+esc(x.dose)+' · '+esc(x.frequency==='daily'?x.dailyCount+' times/day':x.frequency==='asNeeded'?'As needed'+(x.intervalMinutes?' (minimum '+x.intervalMinutes/60+' h)':''):x.intervalMinutes/60+' hours')+'</small></div><button data-edit="'+esc(x.id)+'">Edit</button><button class="secondary" data-archive="'+esc(x.id)+'">Archive</button></div>').join('')+
 '<form id="itemForm" class="formgrid editorrow"><label>Name<input name="name" required value="'+esc(i.name)+'" placeholder="Medication or activity"></label><label>Kind<select name="type"><option value="medication">Medication</option><option value="activity" '+(i.type==='activity'?'selected':'')+'>Activity</option></select></label><label>Frequency<select name="frequency"><option value="interval" '+(freq==='interval'?'selected':'')+'>Every X hours</option><option value="daily" '+(freq==='daily'?'selected':'')+'>X times per day</option><option value="asNeeded" '+(freq==='asNeeded'?'selected':'')+'>As needed</option></select></label><label>Dose / details<input name="dose" value="'+esc(i.dose)+'" placeholder="As prescribed"></label><label id="intervalField"><span id="intervalLabel">Repeat interval (hours)</span><input name="interval" type="number" min="0.01" step="any" value="'+esc(i.intervalMinutes?i.intervalMinutes/60:'')+'" placeholder="Hours"></label><label id="dailyField">Times per day<input name="dailyCount" type="number" min="1" step="1" value="'+esc(i.dailyCount||'')+'"></label><label id="firstField">First due / known permitted time<input type="datetime-local" name="firstAt" value="'+(i.firstAt?localValue(i.firstAt):'')+'"></label><label class="span">Other instructions / limits<input name="notes" value="'+esc(i.notes)+'" placeholder="Optional — maximum doses, stop date, etc."></label><div class="span row"><button class="primary" type="submit">'+(editing?'Save changes':'Add protocol item')+'</button>'+(editing?'<button type="button" id="cancelEdit">Cancel</button>':'')+'</div><p class="note span">Hourly intervals are rolling, not fixed wall-clock schedules. Daily activity reminders are suggestions within waking hours; medication daily counts are tracking only. As-needed entries have no overdue reminders. Other prescribed limits are not automatically enforced.</p></form></section>';
}
function activityLog(logs){
 const zone=data.timeZone||'America/Chicago';
 const dateKey=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'});
 const dayKey=t=>dateKey.format(new Date(t));
 const today=dayKey(Date.now());
 const dateLabel=new Intl.DateTimeFormat(undefined,{timeZone:zone,weekday:'long',month:'short',day:'numeric',year:'numeric'});
 const timeLabel=new Intl.DateTimeFormat(undefined,{timeZone:zone,hour:'numeric',minute:'2-digit'});
 const groups=new Map();
 for(const e of logs){const key=dayKey(e.at);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(e)}
 const rows=Array.from(groups,([key,entries])=>{
  const open=logDayState.has(key)?logDayState.get(key):key===today;
  const title=(key===today?'Today · ':'')+dateLabel.format(new Date(entries[0].at));
  return '<details class="log-day" data-log-day="'+esc(key)+'" '+(open?'open':'')+'><summary><strong>'+esc(title)+'</strong><span>'+entries.length+' '+(entries.length===1?'entry':'entries')+'</span></summary><div class="log-day-entries">'+entries.map(e=>{
   const expanded=expandedLogEntries.has(e.id),name=esc(e.type==='water'?'Liquids':e.name),time=esc(timeLabel.format(new Date(e.at)));
   const detail=e.type==='water'?((e.volumeOz||e.volumeMl/29.5735295625).toFixed(0)+' US fl oz · '+(e.volumeMl/1000).toFixed(3)+' L'):esc(e.type)+' '+esc(e.dose);
   return '<article class="log-entry '+(expanded?'expanded':'')+'"><button type="button" class="log-entry-summary" data-log-expand="'+esc(e.id)+'" aria-expanded="'+expanded+'" aria-controls="log-detail-'+esc(e.id)+'"><strong>'+name+'</strong><span>'+time+'</span><span class="log-entry-chevron" aria-hidden="true">'+(expanded?'−':'+')+'</span></button><div class="logrow log-entry-details" id="log-detail-'+esc(e.id)+'"><div><strong class="log-entry-name">'+name+'</strong><small>'+detail+'</small></div><div class="right"><span class="log-entry-time">'+time+'</span>'+(e.type==='water'?'':'<button class="secondary" data-correct="'+esc(e.id)+'">Correct item</button>')+'</div></div></article>';
  }).join('')+'</div></details>';
 }).join('');
 return '<section class="section"><div class="sectionhead"><h2>Activity log</h2><small>'+logs.length+' total</small></div>'+(rows||'<div class="empty">No activity recorded yet.</div>')+'</section>';
}
function render(){
 if(!cloud){app.innerHTML='<section><h1>Recovery Tracker</h1><p>Sign in using your approved Google account.</p></section>';return}
 if(!data){app.innerHTML='<section class="section setup"><div class="eyebrow">Welcome</div><h1>One step at a time.</h1><p class="muted">Keep your discharge plan and recovery activity in one place.</p><form id="setup"><label>Recovery plan name<input name="name" placeholder="My hip recovery" maxlength="100" required autofocus></label><button class="primary wide">Create recovery plan</button></form><p class="note">Shared with approved family accounts.</p></section>';return}
 const logs=[...data.logs].sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
 app.innerHTML='<div class="intro"><div class="plan-title"><div><div class="eyebrow">My recovery plan</div><h1>'+esc(data.name)+'</h1><p class="muted">'+esc(new Intl.DateTimeFormat(undefined,{dateStyle:'full',timeZone:data.timeZone||'America/Chicago'}).format(new Date()))+'</p><p id="recoveryWeek" class="recovery-week">'+esc(recoveryWeekLabel())+'</p></div><button type="button" class="secondary edit-protocol-icon" id="toggleEditor" aria-label="'+(editor?'Close protocol editor':'Edit protocol')+'" title="'+(editor?'Close protocol editor':'Edit protocol')+'" aria-expanded="'+editor+'"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 5 4 4M4 20l4.5-1 12-12a2.8 2.8 0 0 0-4-4l-12 12L4 20z"/></svg></button></div></div><section class="section"><div class="sectionhead"><h2>Dashboard</h2><small>Live timing</small></div><div id="dashboard">'+dashboard()+'</div><p class="note">Timing reflects your entered protocol only. An elapsed interval is not a medical determination that another dose is safe; follow all prescribed limits and instructions.</p></section>'+
 (editor?editorHTML():activityLog(logs))+
 (pendingRecord?'<div class="record-pending" role="status" aria-live="polite">Saving '+esc(pendingRecord.name)+'… <small>Waiting for confirmation. Please don’t record again.</small></div>':'')+
 '<p class="footer" id="sync">'+esc(syncStatus)+'</p><dialog id="logDialog"><form id="logForm"><h2 id="logTitle">Record activity</h2><label id="logChoice">Activity<select name="item"><option value="">Choose an activity or medication</option>'+data.items.filter(i=>!i.archived).map(i=>'<option value="'+esc(i.id)+'">'+esc(i.name)+' — '+esc(i.dose)+'</option>').join('')+'</select></label><label>Date and time<input name="at" type="datetime-local" required></label><div id="logDetail" class="muted"></div><p class="error" id="logError"></p><div class="row"><button class="primary" type="submit" id="logSubmit" disabled>Record</button><button type="button" id="cancelLog">Cancel</button></div></form></dialog>';configureFrequency();
}
function configureFrequency(){
 const f=document.querySelector('#itemForm');if(!f)return;
 const kind=f.elements.frequency.value, interval=kind!=='daily';
 document.querySelector('#intervalField').hidden=!interval;
 document.querySelector('#intervalLabel').textContent=kind==='asNeeded'?'Minimum interval (optional, hours)':'Repeat interval (hours)';
 f.elements.interval.required=kind==='interval';f.elements.interval.disabled=!interval;
 document.querySelector('#dailyField').hidden=kind!=='daily';f.elements.dailyCount.required=kind==='daily';f.elements.dailyCount.disabled=kind!=='daily';
 document.querySelector('#firstField').hidden=kind==='daily';f.elements.firstAt.disabled=kind==='daily';
}
function openLog(id,correctionId=null){
 const d=document.querySelector('#logDialog'),f=d.querySelector('form');
 const item=id?data.items.find(x=>x.id===id&&!x.archived):null;
 if(id&&!item){alert('This item is no longer available. Refresh before recording.');return}
 const existing=correctionId?data.logs.find(x=>x.id===correctionId):null;
 if(correctionId&&!existing)return;
 recordingItem=item?item.id:null;correctingLog=existing?existing.id:null;
 f.elements.item.value=item?item.id:'';
 f.elements.item.disabled=!!item;f.elements.item.required=false;
 document.querySelector('#logChoice').hidden=!!item;
 f.elements.at.value=localValue(existing?Date.parse(existing.at):Date.now());
 f.elements.at.max=localValue(Date.now());
 f.elements.at.disabled=!!existing;f.elements.at.required=!existing;
 logDetail();d.showModal();
}
function logDetail(){
 const f=document.querySelector('#logForm'),i=data.items.find(x=>x.id===(recordingItem||f.elements.item.value)&&!x.archived);
 document.querySelector('#logTitle').textContent=correctingLog?'Correct recorded item':i?'Record '+i.name:'Record activity';
 document.querySelector('#logDetail').textContent=i?[i.name,i.dose,i.notes].filter(Boolean).join(' · '):'Choose the item explicitly.';
 const submit=document.querySelector('#logSubmit');submit.disabled=!i;submit.textContent=i?(correctingLog?'Correct to '+i.name:'Record '+i.name):'Choose an item';
}
app.addEventListener('toggle',e=>{const day=e.target;if(day.dataset?.logDay)logDayState.set(day.dataset.logDay,day.open)},true);
app.addEventListener('change',e=>{if(e.target.name==='item')logDetail();if(e.target.name==='frequency')configureFrequency()});
app.addEventListener('click',e=>{if(busy||!cloud)return;const b=e.target.closest('button');if(!b)return;
 if(b.id==='toggleEditor'||b.id==='closeEditor'){editor=!editor;editing=null;render();if(editor)document.querySelector('#protocolEditor')?.scrollIntoView({block:'start',behavior:'smooth'});else document.querySelector('#toggleEditor')?.focus({preventScroll:true})}
 else if(b.id==='toggleCompleted'){completedOpen=!completedOpen;refreshDashboard();document.querySelector('#toggleCompleted')?.focus({preventScroll:true})}
 else if(b.dataset.expand){const id=b.dataset.expand;if(expandedCards.has(id))expandedCards.delete(id);else expandedCards.add(id);refreshDashboard(id)}
 else if(b.id==='recordWater'||b.id==='recordWater6'){const now=new Date().toISOString(),volumeOz=b.id==='recordWater6'?6:12;const entry={id:uid(),type:'water',name:'Liquids',volumeOz,volumeMl:RecoveryTiming.glassMl*volumeOz/12,at:now,recordedAt:now};data.logs.push(entry);save(entry)}
 else if(b.id==='cancelEdit'){editing=null;render()}
 else if(b.dataset.log)openLog(b.dataset.log);
 else if(b.dataset.logExpand){const id=b.dataset.logExpand,open=!expandedLogEntries.has(id);if(open)expandedLogEntries.add(id);else expandedLogEntries.delete(id);const row=b.closest?.('.log-entry');if(row){row.classList.toggle('expanded',open);b.setAttribute('aria-expanded',String(open));b.querySelector('.log-entry-chevron').textContent=open?'−':'+'}else render()}
 else if(b.dataset.correct)openLog(null,b.dataset.correct);
 else if(b.id==='cancelLog'){recordingItem=null;correctingLog=null;document.querySelector('#logDialog').close();}
 else if(b.dataset.edit){editing=b.dataset.edit;render();document.querySelector('#itemForm').scrollIntoView({block:'nearest'})}
 else if(b.dataset.archive){if(confirm('Archive this protocol item? Existing log entries are kept.')){data.items.find(i=>i.id===b.dataset.archive).archived=true;editing=null;save()}}
});
app.addEventListener('submit',e=>{e.preventDefault();if(busy||!cloud)return;const f=e.target,v=new FormData(f);
 if(f.id==='setup'){const n=v.get('name').trim();if(!n)return;data={name:n,items:[],logs:[],wakeStart:'06:00',wakeEnd:'22:00',timeZone:'America/Chicago'};save()}
 if(f.id==='surgeryDateForm'){const date=v.get('surgeryDate')||'';if(date&&!RecoveryTiming.validDate(date)){alert('Choose a valid surgery date.');return}data.surgeryDate=date||null;save()}
 if(f.id==='waterGoalForm'){const goal=Number(v.get('waterGoal'));if(!Number.isFinite(goal)||goal<=0)return;data.waterTargetMl=goal*1000;save()}
 if(f.id==='wakeForm'){const start=v.get('wakeStart'),end=v.get('wakeEnd');if(!start||!end||start>=end){alert('Waking hours must start and end on the same day, with end after start.');return}data.wakeStart=start;data.wakeEnd=end;data.timeZone=data.timeZone||'America/Chicago';save()}
 if(f.id==='itemForm'){const name=v.get('name').trim(),frequency=v.get('frequency'),minutes=Number(v.get('interval'))*60,target=Number(v.get('dailyCount'));
 if(!name||!['interval','daily','asNeeded'].includes(frequency))return;
 if(frequency==='interval'&&(!Number.isFinite(minutes)||minutes<=0))return;
 if(frequency==='asNeeded'&&(!Number.isFinite(minutes)||minutes<0))return;
 if(frequency==='daily'&&(!Number.isInteger(target)||target<1))return;
 const item={id:editing||uid(),name,type:v.get('type'),frequency,mode:frequency==='asNeeded'?'permitted':'required',dose:v.get('dose').trim(),intervalMinutes:frequency==='daily'?null:minutes||null,dailyCount:frequency==='daily'?target:null,firstAt:frequency!=='daily'&&v.get('firstAt')?new Date(v.get('firstAt')).toISOString():null,notes:v.get('notes').trim(),archived:false};
 if(editing)data.items=data.items.map(i=>i.id===editing?item:i);else data.items.push(item);editing=null;save()}
 if(f.id==='logForm'){
 const i=data.items.find(x=>x.id===(recordingItem||v.get('item'))&&!x.archived);
 const existing=correctingLog?data.logs.find(x=>x.id===correctingLog):null;
 const at=new Date(existing?existing.at:v.get('at'));
 if(!i){document.querySelector('#logError').textContent='Choose the medication or activity before recording.';return}
 if(!Number.isFinite(+at)||+at>Date.now()){document.querySelector('#logError').textContent='Choose a valid time that is not in the future.';return}
 let entry=null;
 if(existing){
  if(existing.itemId===i.id){document.querySelector('#logError').textContent='Choose the correct replacement item.';return}
  if(!confirm('Correct this existing record from '+existing.name+' to '+i.name+'? Its occurrence time will stay unchanged.'))return;
  const audit={itemId:existing.itemId,name:existing.name,type:existing.type,dose:existing.dose,correctedAt:new Date().toISOString()};
  Object.assign(existing,{itemId:i.id,name:i.name,type:i.type,dose:i.dose,corrections:[...(existing.corrections||[]),audit]});
 }else{
  entry={id:uid(),itemId:i.id,name:i.name,type:i.type,dose:i.dose,at:at.toISOString(),recordedAt:new Date().toISOString()};data.logs.push(entry);
 }
 recordingItem=null;correctingLog=null;save(entry)
 }

});
function refreshDashboard(focusId){
 const el=document.querySelector('#dashboard');if(!el||!data||busy)return;
 const weekLabel=document.querySelector('#recoveryWeek');if(weekLabel)weekLabel.textContent=recoveryWeekLabel();
 const active=document.activeElement;
 const id=focusId||(active&&active.dataset&&active.dataset.expand);
 const completedFocused=active?.id==='toggleCompleted';

 el.innerHTML=dashboard();
 if(id&&el.querySelectorAll)Array.from(el.querySelectorAll('[data-expand]')).find(b=>b.dataset.expand===id)?.focus({preventScroll:true});
 else if(completedFocused)document.querySelector('#toggleCompleted')?.focus({preventScroll:true});
 else if(active?.dataset?.log&&el.querySelectorAll)Array.from(el.querySelectorAll('[data-log]')).find(b=>b.dataset.log===active.dataset.log)?.focus({preventScroll:true});
}
render();setInterval(()=>refreshDashboard(),15000);
window.connectRecoveryCloud=async adapter=>{
 data=await adapter.load();cloud=adapter;syncStatus='Shared plan synced';render();
 adapter.watch(remote=>{if(busy||!cloud||editor||document.querySelector('dialog[open]'))return false;data=remote;render();return true;});
};
window.disconnectRecoveryCloud=()=>{cloud=null;data=null;editor=false;editing=null;recordingItem=null;correctingLog=null;completedOpen=false;pendingRecord=null;expandedCards.clear();logDayState.clear();expandedLogEntries.clear();render()};








