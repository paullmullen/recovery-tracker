(function(root){
  function dayParts(time,zone){
    const p=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(time).map(x=>[x.type,x.value]));
    return {date:p.year+'-'+p.month+'-'+p.day,minute:Number(p.hour)*60+Number(p.minute)};
  }
  // Work in calendar days, not elapsed hours, so DST cannot shift the week.
  function validDate(value){
    if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
    const ms=Date.parse(value+'T00:00:00Z');
    return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===value;
  }
  function recoveryWeek(plan={},now=Date.now()){
    if(!validDate(plan.surgeryDate))return null;
    const today=dayParts(now,plan.timeZone||'America/Chicago').date;
    const days=(Date.parse(today+'T00:00:00Z')-Date.parse(plan.surgeryDate+'T00:00:00Z'))/86400000;
    return days<0?null:Math.floor(days/7)+1;
  }
  function wallTime(date,minute,zone){
    const desired=Date.parse(date+'T00:00:00Z')+minute*60000;
    let guess=desired;
    for(let i=0;i<4;i++){const p=dayParts(guess,zone);guess+=desired-(Date.parse(p.date+'T00:00:00Z')+p.minute*60000);}
    return guess;
  }
  function clock(value,fallback){const m=/^([01][0-9]|2[0-3]):([0-5][0-9])$/.exec(value||'');return m?Number(m[1])*60+Number(m[2]):fallback;}
  function status(item, logs, now=Date.now(), plan={}){
    const last=logs.filter(e=>e.itemId===item.id && Number.isFinite(Date.parse(e.at)) && Date.parse(e.at)<=now).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))[0];
    const zone=plan.timeZone||'America/Chicago';
    const today=dayParts(now,zone);
    const count=logs.filter(e=>e.itemId===item.id&&Number.isFinite(Date.parse(e.at))&&Date.parse(e.at)<=now&&dayParts(Date.parse(e.at),zone).date===today.date).length;
    const base=last?Date.parse(last.at):null;
    if(item.frequency==='daily'){
      const target=Number(item.dailyCount);
      if(!Number.isInteger(target)||target<1)return {last,count,state:'unconfigured',next:null};
      const progress={last,count,target,next:null};
      if(count>=target)return {...progress,state:'complete'};
      if(item.type!=='activity')return {...progress,state:'daily'};
      const start=clock(plan.wakeStart,360),end=clock(plan.wakeEnd,1320);
      if(end<=start||today.minute>=end)return {...progress,state:'daily'};
      const slot=Math.floor(start+(count+0.5)*(end-start)/target);
      const next=wallTime(today.date,slot,zone);
      return {...progress,next,state:now>=next?'due':'waiting'};
    }
    if(item.frequency==='asNeeded'&&!(Number(item.intervalMinutes)>0))return {last,count,state:'asNeeded',next:null};
    const interval=Number(item.intervalMinutes)*60000;
    if(!Number.isFinite(interval)||interval<=0) return {last,count,state:'unconfigured', next:null};
    const first=item.firstAt?Date.parse(item.firstAt):NaN;
    const next=base!==null?base+interval:Number.isFinite(first)?first:null;
    if(next===null) return {last,count,state:'unknown',next:null};
    return {last,count,next,state:next>now?'waiting':item.mode==='required'&&item.frequency!=='asNeeded'?'due':'elapsed'};
  }
  function remaining(ms){
    const m=Math.max(0,Math.ceil(ms/60000)),d=Math.floor(m/1440),h=Math.floor(m%1440/60),r=m%60;
    return [d&&d+'d',h&&h+'h',r&&r+'m'].filter(Boolean).join(' ')||'0m';
  }
  const glassMl=12*29.5735295625, waterTargetMl=4000;
  function waterToday(logs,now=Date.now(),plan={}){
    const zone=plan.timeZone||'America/Chicago',today=dayParts(now,zone).date;
    const entries=logs.filter(e=>e.type==='water'&&!e.voided&&Number.isFinite(e.volumeMl)&&e.volumeMl>0&&Number.isFinite(Date.parse(e.at))&&Date.parse(e.at)<=now&&dayParts(Date.parse(e.at),zone).date===today);
    const target=Number(plan.waterTargetMl);return {count:entries.length,ml:entries.reduce((sum,e)=>sum+e.volumeMl,0),target:Number.isFinite(target)&&target>0?target:waterTargetMl};
  }
  const api={status,remaining,glassMl,waterToday,recoveryWeek,validDate};
  if(typeof module!=='undefined')module.exports=api;else root.RecoveryTiming=api;
})(globalThis);


