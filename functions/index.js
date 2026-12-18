const {initializeApp}=require('firebase-admin/app');
const {getFirestore}=require('firebase-admin/firestore');
const {onDocumentWritten}=require('firebase-functions/v2/firestore');
const {onSchedule}=require('firebase-functions/v2/scheduler');
const {createHash}=require('node:crypto');
const {status}=require('./timing');
initializeApp();
const db=getFirestore();
const recipients=['mullenpaull@gmail.com','nancymullenemail@gmail.com'];
const hash=s=>createHash('sha256').update(s).digest('hex');
async function queueEmail(key,subject,text){
 const ref=db.collection('mail').doc(hash(key));
 try{await ref.create({to:recipients,message:{subject,text}})}catch(err){if(err.code!==6&&err.code!=='already-exists')throw err}
}
async function authorized(uid){return uid==='shared'}
exports.activityRecorded=onDocumentWritten({document:'plans/{uid}',retry:true},async event=>{
 const uid=event.params.uid;if(!await authorized(uid)||!event.data?.after.exists||!event.data.before.exists)return;
 const before=event.data.before.data(),after=event.data.after.data();
 const old=new Set((before.logs||[]).map(e=>e.id));
 for(const entry of after.logs||[])if(!old.has(entry.id)){
  await queueEmail(uid+':event:'+entry.id,'Recovery Tracker: activity recorded','A new recovery activity has been recorded. Open Recovery Tracker to see details.');
 }
});
exports.activityDue=onSchedule({schedule:'every 1 minutes',retryCount:3},async()=>{
 const plans=await db.collection('plans').get(),now=Date.now();
 for(const p of plans.docs){
  if(!await authorized(p.id))continue;
  const plan=p.data();
  for(const item of plan.items||[]){
   if(item.archived||item.mode!=='required'||item.frequency==='asNeeded')continue;
   const s=status(item,plan.logs||[],now,plan);
   if(s.state==='due')await queueEmail(p.id+':due:'+item.id+':'+s.next,'Recovery Tracker: activity due','A required recovery activity is now due according to your entered protocol. Open Recovery Tracker for details.');
  }
 }
});


