const assert=require('node:assert/strict');
const {status,remaining}=require('../public/timing');
const now=Date.parse('2026-12-18T12:00:00Z');
const i={id:'a',mode:'required',intervalMinutes:240,firstAt:'2026-12-18T12:00:00Z'};
assert.equal(status(i,[],now).state,'due');
assert.equal(status({...i,firstAt:null},[],now).state,'unknown');
const logs=[{itemId:'a',at:'2026-12-18T10:20:00Z'},{itemId:'a',at:'2026-12-18T08:00:00Z'},{itemId:'a',at:'2026-12-19T00:00:00Z'}];
assert.equal(status(i,logs,now).next,Date.parse('2026-12-18T14:20:00Z'));
assert.equal(remaining(status(i,logs,now).next-now),'2h 20m');
assert.equal(status({...i,mode:'permitted'},logs,now+4*3600000).state,'elapsed');
assert.equal(status({...i,intervalMinutes:0},[],now).state,'unconfigured');
console.log('Timing tests passed');
const daily={id:'d',type:'activity',mode:'required',frequency:'daily',dailyCount:3};
const central=t=>Date.parse('2026-12-18T'+t+'Z');
assert.equal(status(daily,[],central('12:00:00')).next,central('14:40:00'));
assert.equal(status(daily,[],central('14:40:00')).state,'due');
const entries=[{itemId:'d',at:'2026-12-18T14:00:00Z'},{itemId:'d',at:'2026-12-18T05:59:00Z'},{itemId:'d',at:'2026-12-18T23:00:00Z'}];
assert.equal(status(daily,entries,central('15:00:00')).count,1);
assert.equal(status(daily,entries,central('15:00:00')).next,central('20:00:00'));
assert.equal(status({...daily,type:'medication'},[],central('15:00:00')).next,null);
assert.equal(status({...daily,dailyCount:1},entries,central('15:00:00')).state,'complete');
assert.equal(status(daily,[],Date.parse('2026-12-19T04:01:00Z')).next,null);
assert.equal(status(daily,[],central('12:00:00'),{wakeStart:'08:00',wakeEnd:'20:00'}).next,central('16:00:00'));
const prn={id:'d',frequency:'asNeeded',mode:'permitted'};
assert.equal(status(prn,entries,central('15:00:00')).state,'asNeeded');
assert.equal(status(prn,entries,central('15:00:00')).count,1);
assert.equal(status({...prn,intervalMinutes:120},entries,central('15:00:00')).state,'waiting');
assert.equal(status({...prn,intervalMinutes:120},entries,central('16:01:00')).state,'elapsed');
assert.equal(status(daily,[],Date.parse('2027-07-01T11:00:00Z')).next,Date.parse('2027-07-01T13:40:00Z'));
console.log('Daily, as-needed and waking window tests passed');
const {waterToday,glassMl}=require('../public/timing');
assert.ok(Math.abs(glassMl-354.88235475)<0.00001);
const waterLogs=[
 {type:'water',volumeMl:glassMl,at:'2026-12-18T05:59:00Z'},
 {type:'water',volumeMl:glassMl,at:'2026-12-18T06:00:00Z'},
 {type:'water',volumeMl:glassMl,at:'2026-12-18T13:00:00Z'},
 {type:'medication',volumeMl:100,at:'2026-12-18T08:00:00Z'},
 {type:'water',volumeMl:glassMl,at:'2026-12-18T15:00:00Z'},
];
const w=waterToday(waterLogs,Date.parse('2026-12-18T14:00:00Z'));
assert.equal(w.count,2);
assert.equal(w.ml,2*glassMl);
assert.equal(w.target,4000);
assert.equal(waterToday(waterLogs,Date.parse('2026-12-19T06:00:00Z')).ml,0);
assert.ok(waterToday(Array(12).fill(waterLogs[1]),Date.parse('2026-12-18T14:00:00Z')).ml>4000);
console.log('Water intake and Central midnight boundary tests passed');
const {recoveryWeek,validDate}=require('../public/timing');
const surgery={surgeryDate:'2026-12-17'};
assert.equal(recoveryWeek(surgery,Date.parse('2026-12-17T05:59:00Z')),null);
assert.equal(recoveryWeek(surgery,Date.parse('2026-12-17T06:00:00Z')),1);
assert.equal(recoveryWeek(surgery,Date.parse('2026-12-24T05:59:00Z')),1);
assert.equal(recoveryWeek(surgery,Date.parse('2026-12-24T06:00:00Z')),2);
assert.equal(recoveryWeek(surgery,Date.parse('2026-12-31T06:00:00Z')),3);
assert.equal(recoveryWeek({},now),null);
assert.equal(recoveryWeek({surgeryDate:'2026-02-30'},now),null);
assert.equal(validDate('2028-02-29'),true);
assert.equal(validDate('2026-02-29'),false);
assert.equal(recoveryWeek({surgeryDate:'2027-03-10'},Date.parse('2027-03-17T04:59:00Z')),1);
assert.equal(recoveryWeek({surgeryDate:'2027-03-10'},Date.parse('2027-03-17T05:00:00Z')),2);
console.log('Recovery week, date validation, and DST tests passed');
