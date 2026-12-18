import {firebaseConfig} from './firebase-config.js';
const bar=document.getElementById('account');
const allowed=['mullenpaull@gmail.com','nancymullenemail@gmail.com'];
import {canonical,mergeWrite} from './merge.mjs?v=20261218-sync4';
try{
 const [{initializeApp},{getAuth,GoogleAuthProvider,signInWithPopup,signOut,onAuthStateChanged},{getFirestore,doc,getDocFromServer,runTransaction,onSnapshot}]=await Promise.all([
  import('https://www.gstatic.com/firebasejs/11.1.0/firebase-app.js'),
  import('https://www.gstatic.com/firebasejs/11.1.0/firebase-auth.js'),
  import('https://www.gstatic.com/firebasejs/11.1.0/firebase-firestore.js')
 ]);
 const app=initializeApp(firebaseConfig),auth=getAuth(app),db=getFirestore(app),ref=doc(db,'plans','shared');
 let unwatch=()=>{}, pendingTimer=null;
 const button=(label,action)=>{const b=document.createElement('button');b.textContent=label;b.onclick=action;bar.append(b)};
 onAuthStateChanged(auth,async user=>{
  unwatch();clearInterval(pendingTimer);window.disconnectRecoveryCloud();bar.replaceChildren();
  if(!user||!user.emailVerified||!allowed.includes(user.email)){
   bar.textContent=user?'This account is not authorized. ':'';
   if(user)button('Sign out',()=>signOut(auth));
   else button('Sign in with Google',()=>signInWithPopup(auth,new GoogleAuthProvider()).catch(e=>{bar.textContent='Sign-in failed. ';button('Retry',()=>location.reload())}));
   return;
  }
  bar.textContent=user.email+' ';button('Sign out',()=>signOut(auth));
  let base=null,clearPending=()=>{};
  const read=async()=>{const s=await getDocFromServer(ref);base=s.exists()?s.data():null;clearPending();return structuredClone(base)};
  try{
   await window.connectRecoveryCloud({
    load:read,
    save:async proposed=>{
     const expected=structuredClone(base);
     const committed=await runTransaction(db,async tx=>{
      const s=await tx.get(ref),current=s.exists()?s.data():null;
      const merged=mergeWrite(expected,proposed,current);
      tx.set(ref,merged);
      return merged;
     });
     try{return await read()}catch(e){
      // The transaction already committed; do not report a failed record.
      console.warn('Recovery Tracker: save committed; refresh failed',e.code||e.name);
      base=structuredClone(committed);clearPending();return structuredClone(committed);
     }
    },
    watch:callback=>{
     let pending,hasPending=false;clearPending=()=>{hasPending=false};
     const applyPending=()=>{
      if(!hasPending)return;
      if(canonical(pending)===canonical(base)){hasPending=false;return}
      if(callback(structuredClone(pending))){base=pending;hasPending=false}
     };
     pendingTimer=setInterval(applyPending,1000);
     unwatch=onSnapshot(ref,{includeMetadataChanges:true},s=>{
     if(s.metadata.fromCache||s.metadata.hasPendingWrites)return;
     const remote=s.exists()?s.data():null;
     pending=remote;hasPending=true;applyPending();
    },()=>{clearInterval(pendingTimer);window.disconnectRecoveryCloud();bar.textContent='Connection lost. Reload to reconnect.'})}
   });
  }catch(e){window.disconnectRecoveryCloud();bar.append(' Unable to load shared plan. ');button('Retry',()=>location.reload())}
 });
}catch(e){bar.textContent='Connection unavailable. Reload to try again.'}




