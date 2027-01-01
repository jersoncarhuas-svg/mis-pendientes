'use strict';
// Da a la app lo que antes ponía Claude: lista en Firebase, Google Calendar y micrófono del navegador.
(()=>{
const C=window.CONFIG_FIREBASE||{},puesto=!!(C.apiKey&&C.projectId),pag=location.origin+location.pathname;
let auth,fs,tok='',vence=0,pide=null,listo;const entro=new Promise(r=>listo=r);
const TK='gcal';
try{const t=JSON.parse(localStorage.getItem(TK));if(t&&t.v>Date.now()){tok=t.t;vence=t.v}}catch{}
const guardaTok=t=>{tok=t||'';vence=t?Date.now()+3300000:0;try{t?localStorage.setItem(TK,JSON.stringify({t,v:vence})):localStorage.removeItem(TK)}catch{}};
// Al cerrar sesión no queda nada del calendario en el equipo.
const olvida=()=>{guardaTok('');try{for(const k of Object.keys(localStorage))if(k.startsWith('calCache:'))localStorage.removeItem(k)}catch{}};
function prov(correo){const p=new firebase.auth.GoogleAuthProvider();p.addScope('https://www.googleapis.com/auth/calendar.events');p.setCustomParameters(correo?{login_hint:correo}:{prompt:'select_account'});return p}
// El permiso de Google dura cerca de una hora. Se renueva dentro de un toque, para que el navegador deje abrir la ventana.
function permiso(fondo){if(tok&&vence>Date.now())return Promise.resolve(tok);if(pide)return pide;
  if(fondo||navigator.userActivation&&!navigator.userActivation.isActive)return Promise.reject({code:'needs_reauth'});
  const u=auth.currentUser;return pide=u.reauthenticateWithPopup(prov(u.email)).then(r=>{const t=r.credential&&r.credential.accessToken;if(!t)throw{code:'needs_reauth'};guardaTok(t);return t}).catch(e=>{console.error(e);throw{code:'needs_reauth'}}).finally(()=>pide=null)}
async function google(metodo,ruta,cuerpo,fondo){const t=await permiso(fondo);let r;
  try{r=await fetch('https://www.googleapis.com/calendar/v3/calendars/'+ruta,{method:metodo,headers:{Authorization:'Bearer '+t,...(cuerpo?{'Content-Type':'application/json'}:{})},body:cuerpo?JSON.stringify(cuerpo):undefined})}catch{throw{code:'unavailable'}}
  if(r.status===401){guardaTok('');throw{code:'needs_reauth'}}
  if(r.status===404||r.status===410)throw{code:'tool_error',message:'not found'};
  if(!r.ok){const m=await r.text().catch(()=>'');throw{code:r.status===403&&/insufficient|scope/i.test(m)?(guardaTok(''),'approval_required'):r.status===403&&/not been used|disabled|accessNotConfigured/i.test(m)?'api':'tool_error',message:m.slice(0,300)}}
  return r.status===204?{}:r.json()}
const iso=(s)=>new Date(s).toISOString();
const herr={
  async list_events(i){const q=new URLSearchParams({timeMin:iso(i.startTime),timeMax:iso(i.endTime),timeZone:i.timeZone,singleEvents:'true',orderBy:'startTime',maxResults:String(i.pageSize||100),maxAttendees:'1',fields:'nextPageToken,items(id,eventType,recurringEventId,status,summary,description,location,start,end,hangoutLink,htmlLink,conferenceData/entryPoints,attendees(self,responseStatus))',...(i.pageToken?{pageToken:i.pageToken}:{})});
    const r=await google('GET',encodeURIComponent(i.calendarId||'primary')+'/events?'+q,undefined,i.fondo);
    return{nextPageToken:r.nextPageToken,events:(r.items||[]).map(e=>{const v=((e.conferenceData||{}).entryPoints||[]).find(x=>x.entryPointType==='video');return{...e,conferenceUrl:e.hangoutLink||(v&&v.uri)||''}})}},
  async create_event(i){return google('POST','primary/events',{summary:i.summary,description:i.description,start:{dateTime:i.startTime,timeZone:i.timeZone},end:{dateTime:i.endTime,timeZone:i.timeZone},transparency:'transparent',visibility:'private',reminders:{useDefault:false,overrides:i.overrideReminders},...(i.recurrenceData?{recurrence:i.recurrenceData}:{})})},
  async delete_event(i){return google('DELETE','primary/events/'+encodeURIComponent(i.eventId))}};
const mcp={callTool:async(_,t,i)=>({payload:await herr[t](i)})};
// Sin red, Firestore espera para siempre: mejor avisar que no se guardó.
const escribir=f=>navigator.onLine===false?Promise.reject({code:'unavailable'}):f();
function base(uid){const r='usuarios/'+uid+'/',doc=k=>{const d=fs.doc(r+k);return{id:d.id,get:()=>d.get(),set:v=>escribir(()=>d.set(v)),update:v=>escribir(()=>d.update(v)),delete:()=>escribir(()=>d.delete()),onSnapshot:(a,b)=>d.onSnapshot({includeMetadataChanges:true},a,b)}};
  return{doc,collection:c=>{let q=fs.collection(r+c);return{limit(n){q=q.limit(n);return this},onSnapshot:(a,b)=>q.onSnapshot({includeMetadataChanges:true},a,b)}}}}
function voz(){const g=window.vozGrabada&&vozGrabada();if(g)return g;const R=window.SpeechRecognition||window.webkitSpeechRecognition;if(!R||/iPhone|iPad/.test(navigator.userAgent)||(/Macintosh/.test(navigator.userAgent)&&navigator.maxTouchPoints>1))return null;
  let p,f,s,r=null,ses=null;
  const CAUSA={'not-allowed':'Chrome no tiene permiso para usar el micrófono. Toca el ícono que está a la izquierda de la dirección de la página, entra a Permisos y activa Micrófono.',
    'service-not-allowed':'Este equipo no deja usar el servicio de voz. Revisa que la app Google esté activa y con permiso de micrófono.',
    'audio-capture':'No encontré un micrófono que funcione. Si tienes un equipo Bluetooth conectado, desconéctalo y prueba otra vez.',
    network:'No hay conexión con el servicio de voz de Google. Revisa tu internet.','language-not-supported':'El servicio de voz de este equipo no tiene español.',
    mudo:'El micrófono abrió, pero no entró sonido. Puede que lo esté usando otra app, como una llamada, o un equipo Bluetooth. Ciérralos y prueba otra vez.',
    callado:'El dictado de Chrome abrió, pero no devolvió nada. No parece ser tu micrófono, sino el servicio de voz del equipo. Para confirmarlo, toca la campana y luego Probar micrófono.',
    ruido:'Escuché sonido, pero no entendí las palabras. Habla más cerca del equipo y prueba otra vez.',
    servicio:'El servicio de voz de este equipo no respondió. Revisa que la app Google esté activa y actualizada.'};
  function acaba(x,err){if(ses!==x)return;ses=null;r=null;clearTimeout(x.t);const t=(x.firme||x.parcial).trim();
    if(t){f({text:t});return s({state:'idle',reason:'viewer_stopped'})}
    const c=CAUSA[err]?err:!x.abrio?'servicio':x.sonido?'ruido':err?'mudo':'callado';console.warn('voz',err,c);
    s({state:'idle',reason:'viewer_stopped',detalle:CAUSA[c]+' (Código: '+(err||c)+' '+x.rastro.join(' ').slice(0,170)+')'})}
  function escucha(x){const q=r=new R();let err='';const [idioma,parciales]=x.modos[Math.min(x.veces,x.modos.length-1)];q.lang=idioma;q.interimResults=parciales;q.continuous=false;const nota=n=>x.rastro.push(n+((Date.now()-x.ini)/1000).toFixed(1));x.rastro.push('['+idioma+(parciales?'':' simple')+']');
    for(const[k,n]of[['audiostart','a'],['speechend','f'],['audioend','c'],['nomatch','x']])q.addEventListener&&q.addEventListener(k,()=>nota(n));
    clearTimeout(x.t);x.t=setTimeout(()=>{try{q.abort()}catch{}acaba(x,x.abrio?'':'servicio')},x.abrio?20000:9000);
    q.onstart=()=>{nota('i');if(ses!==x)return;const ya=x.abrio;x.abrio=true;clearTimeout(x.t);x.t=setTimeout(()=>{try{q.abort()}catch{}acaba(x,'')},30000);if(!ya)s({state:'listening'});if(x.fin)q.stop()};
    q.onsoundstart=()=>{nota('s');x.sonido=true};q.onspeechstart=()=>{nota('v');x.sonido=true};
    // En Android el resultado firme a veces no llega o llega vacío: por eso se guarda también lo último que se fue oyendo.
    q.onresult=e=>{nota('r');if(ses!==x)return;let t='',firme=true;for(let i=0;i<e.results.length;i++){t+=e.results[i][0].transcript;firme=firme&&e.results[i].isFinal}if(!t.trim())return;x.sonido=true;x.parcial=t;if(firme)x.firme=t;p({text:t})};
    q.onerror=e=>{err=e.error;nota('e:'+err+' ')};
    q.onend=()=>{nota('z');if(ses!==x)return;const t=x.firme||x.parcial;
      if(!t&&!x.fin&&err==='language-not-supported'&&x.veces<x.modos.length-1){x.veces++;return escucha(x)}
      // Android corta muy rápido si demoras en hablar: vuelve a escuchar hasta unos 12 segundos.
      if(!t&&!x.fin&&x.abrio&&(!err||err==='no-speech')&&Date.now()-x.ini<16000&&x.veces++<4){if(Date.now()-x.ini>2500)p({text:'No te oí bien. Dilo otra vez.'});return setTimeout(()=>ses===x&&(x.fin?acaba(x,err):escucha(x)),250)}
      acaba(x,err)};
    try{q.start()}catch(e){console.error(e);acaba(x,'servicio')}}
  return{onPartial:x=>p=x,onFinal:x=>f=x,onState:x=>s=x,
    stop:async()=>{const x=ses;if(!x)return;x.fin=true;try{r.stop()}catch{}clearTimeout(x.t);x.t=setTimeout(()=>acaba(x,''),6000);if(!x.parcial)p({text:'Un momento…'})},
    start:async({language})=>{if(ses)return;const suyo=(navigator.languages||[navigator.language]).find(l=>/^es/i.test(l))||'es-ES';
      // Primero el idioma del equipo, como el micrófono de Chrome. Si no responde, lo pide de la forma más simple.
      ses={modos:[[suyo,true],[suyo,false],['es-ES',false],['es-US',false]],rastro:[],firme:'',parcial:'',sonido:false,abrio:false,fin:false,ini:Date.now(),veces:0};escucha(ses)}}}
// Le pasa a la app de alarma, en este mismo equipo, el permiso para leer las alarmas. Solo la app con ese nombre de paquete lo recibe.
function conectar(){const u=auth&&auth.currentUser;if(!u)return;const e=encodeURIComponent;location.href='intent://conectar#Intent;scheme=mispendientes;package=pe.mispendientes.alarma;S.r='+e(u.refreshToken)+';S.u='+e(u.uid)+';S.browser_fallback_url='+e(pag+'?alarma=falta')+';end'}
window.NUBE={url:pag,conectar,get nombre(){const n=auth&&auth.currentUser&&auth.currentUser.displayName;return n?', '+n.split(' ')[0]:''},
  err:{needs_reauth:'falta renovar tu permiso de Google; toca Reintentar',approval_required:'falta tu permiso para usar Google Calendar; toca Reintentar y márcalo',api:'falta activar Google Calendar API en tu proyecto de Google',unavailable:'no hay conexión'}};
// Se actualiza sola: al abrir o volver a la app mira si hay una versión nueva. No recarga si estás escribiendo o hablando.
const V=window.VERSION||{};let vista=0;
async function revisa(){if(!V.v||document.hidden||navigator.onLine===false||Date.now()-vista<30000)return;vista=Date.now();try{const n=await(await fetch('version.json?t='+Date.now(),{cache:'no-store'})).json();
  if(n.v===V.v||document.querySelector('dialog[open]')||new URLSearchParams(location.search).get('v')===n.v)return;location.replace(pag+'?v='+n.v)}catch{}}
document.addEventListener('visibilitychange',revisa);setInterval(revisa,300000);
document.addEventListener('DOMContentLoaded',()=>{document.querySelectorAll('.ver').forEach(e=>e.textContent=V.n?'Versión '+V.n:'');revisa()});
window.claude={use:async n=>{if(n==='dictation')return voz();if(n==='sample')return null;const u=await entro;NUBE.uid=u.uid;return n==='db'?base(u.uid):n==='mcp'?mcp:null}};
document.addEventListener('DOMContentLoaded',()=>{const d=document.getElementById('entrar'),b=document.getElementById('en-b'),m=document.getElementById('en-m'),sal=document.getElementById('salir');
  if(!puesto){m.textContent='Falta conectar esta página con tu Firebase.';b.hidden=true;return}
  if(!window.firebase){m.textContent='No se pudo cargar. Revisa tu conexión y vuelve a abrir la página.';b.hidden=true;return}
  firebase.initializeApp(C);auth=firebase.auth();fs=firebase.firestore();fs.settings({ignoreUndefinedProperties:true,merge:true});
  b.onclick=async()=>{b.disabled=true;m.textContent='Abriendo Google…';try{const r=await auth.signInWithPopup(prov());guardaTok(r.credential&&r.credential.accessToken)}catch(e){console.error(e);m.textContent=e.code==='auth/popup-blocked'?'Tu navegador bloqueó la ventana de Google. Permítela y toca otra vez.':e.code==='auth/unauthorized-domain'?'Falta autorizar esta página en Firebase.':'No se pudo entrar. Toca otra vez.'}b.disabled=false};
  let antes=null;auth.onAuthStateChanged(u=>{if(antes&&(!u||u.uid!==antes))return location.reload();if(u){antes=u.uid;d.hidden=true;listo(u)}else{olvida();d.hidden=false;b.hidden=false;m.textContent='Tu lista es privada: solo se ve con tu cuenta.'}});
  document.getElementById('voz-n').hidden=!(window.vozGrabada&&vozGrabada());
  // Graba 4 segundos y los reproduce aquí mismo. El audio no sale del equipo ni se guarda.
  const pm=document.getElementById('pru-mic'),pr=document.getElementById('pru-res');
  pm.onclick=async()=>{pm.disabled=true;let fl,ctx,t;const di=m=>pr.textContent=m;try{di('Abriendo el micrófono…');fl=await navigator.mediaDevices.getUserMedia({audio:true});
      const A=window.AudioContext||window.webkitAudioContext;ctx=new A();ctx.resume().catch(()=>{});const an=ctx.createAnalyser(),d=new Uint8Array(1024);an.fftSize=1024;ctx.createMediaStreamSource(fl).connect(an);let max=0;
      const rec=new MediaRecorder(fl),tr=[];rec.ondataavailable=e=>tr.push(e.data);const para=new Promise(r=>rec.onstop=r);rec.start();const ini=Date.now();
      await new Promise(ok=>t=setInterval(()=>{an.getByteTimeDomainData(d);let q=0;for(const v of d)q+=(v-128)**2;const n=Math.sqrt(q/1024);max=Math.max(max,n);di('Habla ahora… '+'▮'.repeat(Math.min(12,Math.ceil(n/2))));if(Date.now()-ini>4000)ok()},100));
      clearInterval(t);rec.stop();await para;fl.getTracks().forEach(x=>x.stop());
      if(max<=2.5)di('No entró sonido a la página. Resultado: SIN SONIDO');else{di('Tu micrófono funciona en esta página. Escúchate. Resultado: CON SONIDO');const a=new Audio(URL.createObjectURL(new Blob(tr,{type:rec.mimeType})));a.onended=()=>URL.revokeObjectURL(a.src);a.play().catch(()=>{})}
    }catch(e){console.error(e);di((e.name==='NotAllowedError'?'La página no tiene permiso para usar el micrófono.':'No se pudo abrir el micrófono.')+' Resultado: '+(e.name||'ERROR'))}
    finally{clearInterval(t);if(fl)fl.getTracks().forEach(x=>x.stop());if(ctx)ctx.close().catch(()=>{});pm.disabled=false}};
  sal.onclick=()=>{olvida();auth.signOut()}});
})();
