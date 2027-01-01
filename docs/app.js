'use strict';{
const $=i=>document.getElementById(i);
const p2=n=>String(n).padStart(2,'0'),iso=d=>d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate());
const dt=(f,h='12:00')=>{const[a,b,c]=f.split('-').map(Number),[x,y]=h.split(':').map(Number);return new Date(a,b-1,c,x,y)};
const hoy=()=>iso(new Date()),mas=(f,n)=>{const d=dt(f);d.setDate(d.getDate()+n);return iso(d)};
const fmt=(f,o)=>new Intl.DateTimeFormat('es',o).format(dt(f));
const hora=h=>new Intl.DateTimeFormat('es-PE',{hour:'numeric',minute:'2-digit',hour12:true}).format(dt('2026-01-01',h));
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const REP={diario:'todos los días',laboral:'lunes a viernes',semanal:'cada semana'};
let D={items:[],aviso:{activo:true,hora:'08:00'}},items=new Map(),listo=false,avisoListo=false,db=null,mcp,sample=null,editId=null,vista='lev',menu='hoy',dia='',mesv='',tt;
const CAL='Google Calendar',URLAPP=NUBE.url;
const local=d=>iso(d)+'T'+p2(d.getHours())+':'+p2(d.getMinutes())+':00';
const RULE={diario:'FREQ=DAILY',laboral:'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR',semanal:'FREQ=WEEKLY'};
// Lista compartida: cada pendiente es un documento. Lo que falta guardar aquí manda sobre lo que llega.
let base=new Map();const pend=new Map(),colaDb=new Map(),evs=new Map(),PROPIOS=['eventId','clave','avisoError','id'];
function cambios(v,n){const o={};for(const k in n)if(!PROPIOS.includes(k)&&JSON.stringify(n[k])!==JSON.stringify(v[k]))o[k]=n[k];
  if(o.hechos){o.hechos={...n.hechos};for(const f in v.hechos||{})if(!(f in o.hechos))o.hechos[f]=false}return o}
function escribe(id,f){pend.set(id,(pend.get(id)||0)+1);const p=(colaDb.get(id)||Promise.resolve()).catch(()=>{}).then(f);colaDb.set(id,p);
  return p.finally(()=>{const n=pend.get(id)-1;n?pend.set(id,n):pend.delete(id)})}
const mal=e=>{console.error(e);items=new Map(base);pintar();toast('No se guardó. Revisa tu conexión e inténtalo otra vez.')};
function salvar(){if(!listo||!db){toast('Tu lista todavía está cargando.');items=new Map(base);pintar();return false}
  const v=base;base=new Map(items);
  for(const[id,n]of items){const a=v.get(id);if(a===n)continue;const ref=db.doc('pendientes/'+id);
    if(!a){const{id:_,...d}=n;escribe(id,()=>ref.set({...d,eventId:'',clave:'',avisoError:''})).then(()=>{if(n.hora)sync(id)},e=>{base.delete(id);mal(e)})}
    else{const c=cambios(a,n);if(Object.keys(c).length)escribe(id,()=>ref.update(c)).then(()=>{if(n.hora||a.hora)sync(id)},e=>{base.set(id,a);mal(e)})}}
  for(const[id,a]of v)if(!items.has(id))escribe(id,()=>db.doc('pendientes/'+id).delete()).then(()=>enCola(id,async()=>{const e=evs.get(id);if(e){await borrar(e);evs.delete(id)}}).catch(e=>toast('Eliminado, pero su aviso sigue en Google Calendar: '+porque(e)+'.')),e=>{base.set(id,a);mal(e)});
  pintar();return true}
const ERR={needs_reauth:'vuelve a conectar Google Calendar en Claude, Ajustes, Conectores',server_not_connected:'conecta Google Calendar en Claude, Ajustes, Conectores',approval_required:'falta tu permiso para usar Google Calendar',not_in_manifest:'falta tu permiso para usar Google Calendar',consent_required:'falta tu permiso para usar Google Calendar',selection_required:'elige qué Google Calendar usar',sin:'Google Calendar no está disponible en esta vista'};
Object.assign(ERR,NUBE.err);const porque=e=>ERR[e&&e.code]||'Google Calendar no respondió';
async function cal(tool,input){mcp??=await claude.use('mcp');if(!mcp)throw{code:'sin'};let r=(await mcp.callTool(CAL,tool,input)).payload;if(typeof r==='string')try{r=JSON.parse(r)}catch{}return r}
async function crear(titulo,ini,mins,regla,desc){
  const fin=new Date(ini.getTime()+600000);
  const r=await cal('create_event',{summary:titulo,startTime:local(ini),endTime:local(fin),timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone,description:desc,availability:'AVAILABILITY_FREE',visibility:'private',overrideReminders:[...new Set(mins)].map(m=>({method:'popup',minutes:m})),...(regla?{recurrenceData:['RRULE:'+regla]}:{})});
  const id=r&&(r.id||r.eventId||(r.event&&r.event.id));if(!id)throw{code:'forma'};return id}
async function borrar(id){try{await cal('delete_event',{eventId:id})}catch(e){if(!(e.code==='tool_error'&&/not.?found|deleted|404|410/i.test(e.message||'')))throw e}}

// Una operación a la vez por pendiente, siempre sobre lo que está guardado.
const cola=new Map(),enCola=(id,f)=>{const p=(cola.get(id)||Promise.resolve()).then(f,f);cola.set(id,p);return p};
const doble=()=>D.aviso.doble!==false,clave=x=>JSON.stringify([x.titulo,x.fecha,x.hora,x.repite,x.antes,doble()]);
const minutos=x=>doble()?[+x.antes||10,0]:[+x.antes||0];
function inicio(x){if(!x.hora||!x.fecha)return null;if(!x.repite)return x.hecho?null:dt(x.fecha,x.hora);let f=sig(x,hoy());if(f&&dt(f,x.hora)<=new Date())f=sig(x,mas(f,1));return f?dt(f,x.hora):null}
const sync=id=>enCola(id,async()=>{
  const ref=db.doc('pendientes/'+id),s=await ref.get();if(!s.exists)return;
  const x=s.data(),ini=inicio(x),va=ini&&ini>new Date();
  if(va&&x.eventId&&x.clave===clave(x))return;
  if(!va&&!x.eventId){if(x.avisoError)await ref.update({avisoError:''});if(x.hora&&!x.hecho&&!mudos.has(id))toast('Esa hora ya pasó: este pendiente no tendrá aviso.');return}
  if(!va&&x.hecho&&dt(x.fecha,x.hora||'00:00')<new Date())return;
  let ev=x.eventId||'';
  try{if(ev){await borrar(ev);ev='';evs.delete(id)}
    if(va){const falta=Math.floor((ini-new Date())/60000);ev=await crear(x.titulo,ini,minutos(x).map(m=>m<=falta?m:0),RULE[x.repite],(x.nota?x.nota+'\n\n':'')+'Pendiente de tu lista Mis pendientes: '+URLAPP)}
    if(ev)evs.set(id,ev);
    if(!(await ref.get()).exists){if(ev){await borrar(ev);evs.delete(id)}return}
    await ref.update({eventId:ev,clave:ev?clave(x):'',avisoError:''});
  }catch(e){console.error(e);await ref.update({eventId:ev,clave:'',avisoError:porque(e)}).catch(()=>{});if(!mudos.has(id))toast('Pendiente guardado, pero sin aviso: '+porque(e)+'.')}
});

const toca=(x,f)=>{if(!x.repite)return x.fecha===f;if(f<x.fecha||(x.hechos||{})[f]==='mov')return false;const d=dt(f).getDay();return x.repite==='diario'||(x.repite==='laboral'?d>0&&d<6:d===dt(x.fecha).getDay())};
const hecho=(x,f)=>x.repite?!!(x.hechos||{})[f]&&x.hechos[f]!=='mov':!!x.hecho;
const sig=(x,desde)=>{for(let i=0,f=desde>x.fecha?desde:x.fecha;i<8;i++,f=mas(f,1))if(toca(x,f))return f};

function toast(m,undo){const t=$('toast'),b=t.lastElementChild;t.firstElementChild.textContent=m;b.hidden=!undo;b.onclick=()=>{t.hidden=true;undo&&undo()};t.hidden=false;clearTimeout(tt);tt=setTimeout(()=>t.hidden=true,undo?8000:5000)}
function nota(m){$('nota').textContent=m||'';$('nota').hidden=!m}
const nuevoId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
// Si el momento de "antes" ya pasó pero la hora no, avisa a la hora.
function ajusta(x){if(x.fecha&&x.hora&&!x.repite&&x.antes){const s=dt(x.fecha,x.hora),n=new Date();if(s>n&&s-x.antes*60000<=n)x.antes=0}return x}
const cambiar=(id,d)=>{const x=items.get(id);if(!x)return;const n={...x,...d};if(['fecha','hora','repite','antes'].some(k=>k in d&&d[k]!==x[k]))n.pospuesto=0;items.set(id,ajusta(n))};
// Cerrar un día pasado cuenta para ese día, no para hoy.
const cuandoOk=f=>(f&&f<hoy()?dt(f,'20:00'):new Date()).toISOString();
function marcar(id,f){const x=items.get(id);if(!x)return;const h=!hecho(x,f),ya=h?cuandoOk(f):'';
  cambiar(id,x.repite?{hechos:{...x.hechos,[f]:h?ya:false},pospuesto:0}:{hecho:h,hechoEl:ya,pospuesto:0});return h}
function eliminar(id){const x=items.get(id);if(!x)return;items.delete(id);if(salvar())toast('Eliminado: '+x.titulo,()=>{items.set(id,x);salvar()})}
const I={tel:'<path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2"/>',pag:'<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><circle cx="12" cy="12" r="2.6"/><path d="M6 12h.01M18 12h.01"/>',env:'<path d="M21 3 10 14M21 3l-7 18-4-7-7-4z"/>',reu:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.6a6.5 6.5 0 0 1 3.5 5.4"/>',com:'<path d="M3 4h2.5l2 11h10.5l2-8H6.2"/><circle cx="9" cy="19.5" r="1.3"/><circle cx="17" cy="19.5" r="1.3"/>',rev:'<circle cx="11" cy="11" r="7"/><path d="m16.5 16.5 4.5 4.5"/>',otr:'<rect x="4" y="4" width="16" height="17" rx="3"/><path d="M8.5 2.5v3M15.5 2.5v3M8 13l2.7 2.7L16 10.5"/>'};
const TIPO={tel:'Llamadas',pag:'Pagos',env:'Envíos',reu:'Reuniones',com:'Compras',rev:'Revisiones',otr:'Otros'};
const tipo=s=>/^(llam|telef|timbr)/i.test(s)?'tel':/^(pag|cobr|deposit|transfer|factur|abon)/i.test(s)?'pag':/^(envi|mand|entreg|respond|escrib|correo)/i.test(s)?'env':/^(reuni|junta|entrevist|coordin|visit|cita)/i.test(s)?'reu':/^(compr|pedir|cotiz)/i.test(s)?'com':/^(revis|verific|ver |busc|supervis|control)/i.test(s)?'rev':'otr';
const svgT=t=>`<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${I[t]}</svg>`,icono=s=>svgT(tipo(s));
const TICK='<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7"/></svg>';
const cap=s=>s.replace(/^./,c=>c.toUpperCase()),largo=f=>fmt(f,{weekday:'long',day:'numeric',month:'long'});
function fila([x,f]){const h=hecho(x,f),t=hoy(),late=!h&&!x.cal&&!x.repite&&x.fecha&&(x.fecha<t||(x.fecha===t&&x.hora&&dt(x.fecha,x.hora)<new Date())),m=[];
  if(late)m.push('<em>'+(x.fecha<t?'Atrasado, era el '+fmt(x.fecha,{day:'numeric',month:'short'}):'Ya pasó la hora')+'</em>');if(x.hora&&menu!=='cal')m.push(hora(x.hora));if(x.repite)m.push(cap(REP[x.repite]||''));if(!h&&!m.length&&!x.hora)m.push(x.fecha?'Durante el día':'Sin fecha');if(x.cal){const q=marcas.get(x.id.slice(2));m.push(q&&q.a?'Google Calendar, pasado del '+corto(q.fecha):'Google Calendar')}if(x.avisoError&&!h)m.push('<em>Sin aviso, toca la campana</em>');if(x.orig&&x.orig<x.fecha&&!h)m.push('Pasado del '+corto(x.orig));if(x.nota)m.push(esc(x.nota.length>60?x.nota.slice(0,60)+'…':x.nota));
  return `<div class="it ${h?'done':late?'late':''}" data-i="${esc(x.id)}" data-f="${f}"><div class="in"><div class="ic">${svgT(tipoX(x))}</div><button class="tx" data-e><b>${esc(x.titulo)}</b>${m.length?'<span>'+m.join(' · ')+'</span>':''}</button><button class="ck" data-c aria-pressed="${h}" aria-label="${h?'Volver a pendiente':'Marcar OK'}: ${esc(x.titulo)}"><i>${TICK}</i></button></div></div>`}
const orden=(a,b)=>(a.fecha||'9').localeCompare(b.fecha||'9')||(a.hora||'99').localeCompare(b.hora||'99')||(a.creado||'').localeCompare(b.creado||'');
const prox=x=>{let f=sig(x,mas(hoy(),1));for(let i=0;f&&hecho(x,f)&&i<8;i++)f=sig(x,mas(f,1));return f};
function grupos(){const t=hoy(),all=[...items.values()].sort(orden),c=calGrupos();return{
  lev:[...all.filter(x=>x.repite?toca(x,t)&&!hecho(x,t):!x.hecho&&x.fecha&&x.fecha<=t),...c.lev].sort(orden).map(x=>[x,t]),
  pen:[...all.filter(x=>x.repite?!toca(x,t):!x.hecho&&(!x.fecha||x.fecha>t)).map(x=>[x,x.repite?prox(x)||x.fecha:x.fecha||t]),...c.pen.map(x=>[x,x.fecha])].sort((a,b)=>(a[0].fecha?a[1]:'9').localeCompare(b[0].fecha?b[1]:'9')||(a[0].hora||'99').localeCompare(b[0].hora||'99')),
  ok:f=>[...all.filter(x=>x.repite?hecho(x,f):x.hecho&&x.hechoEl&&iso(new Date(x.hechoEl))===f),...calHechos(f)].map(x=>[x,f])}}
// Trabajos de Google Calendar como pendientes. Solo se lee el calendario: el OK se guarda aparte, en 'calendario/'.
const marcas=new Map(),SEM2=14,esCal=id=>String(id).startsWith('g:'),tipoX=x=>{const k=tipo(x.titulo);return k==='otr'&&x.g&&x.g.url?'reu':k},cuenta=g=>!g.fer&&!g.no&&g.resp!=='declined';
const deCal=(g,f)=>{const m=marcas.get(g.id);return{id:'g:'+g.id,cal:true,g,titulo:g.titulo,fecha:f,hora:g.hora,repite:'',hecho:!!(m&&m.hechoEl),hechoEl:m?m.hechoEl:''}};
// Un evento con hora cuenta el día en que empieza; uno de todo el día, cada día que dura.
// Los que él pasó a otro día salen solo en el día nuevo; en Google Calendar siguen igual.
const okCal=k=>!!(marcas.get(k)||{}).hechoEl,pasados=f=>[...marcas].filter(([,m])=>m.a===f).map(([k])=>({...gid(k),base:k}));
const calDe=f=>[...gdel(f).filter(g=>cuenta(g)&&(!g.hora||g.f0===f)&&!(marcas.get(g.id)||{}).a),...pasados(f)].map(g=>deCal(g,f));
// De lo que se repite solo sale la próxima vez, y nada si ya toca hoy.
function calGrupos(){const t=hoy(),h=calDe(t),ya=new Set(h.map(x=>x.g.base)),pen=[];for(let i=1;i<=SEM2;i++)for(const x of calDe(mas(t,i)))if(!x.hecho&&!ya.has(x.g.base)){ya.add(x.g.base);pen.push(x)}return{lev:h.filter(x=>!x.hecho),pen}}
const calHechos=f=>[...marcas].filter(([,m])=>m.hechoEl&&iso(new Date(m.hechoEl))===f).map(([k,m])=>({id:'g:'+k,cal:true,g:gid(k),titulo:m.titulo,fecha:m.a||m.fecha,hora:m.hora,repite:'',hecho:true,hechoEl:m.hechoEl})).sort(orden);
function marcarCal(id,f){const k=id.slice(2),v=marcas.get(k),g=gid(k);if(!listo||!db){toast('Tu lista todavía está cargando.');return}if(!v&&!g)return;
  const n=okCal(k)?v.a?{...v,hechoEl:''}:null:{...(v||{titulo:g.titulo.slice(0,200),fecha:g.hora?g.f0:f,hora:g.hora}),hechoEl:cuandoOk(f)};ponMarca(k,n);return !!(n&&n.hechoEl)}
function ponMarca(k,n){const v=marcas.get(k),ref=db.doc('calendario/'+k);
  n?marcas.set(k,n):marcas.delete(k);pintar();escribe('g:'+k,()=>n?ref.set(n):ref.delete()).catch(e=>{console.error(e);v?marcas.set(k,v):marcas.delete(k);pintar();toast('No se guardó. Revisa tu conexión e inténtalo otra vez.')})}
// Copia en este equipo de lo último leído, para que salga apenas abres aunque falte renovar el permiso de Google.
const cajon=()=>window.NUBE&&NUBE.uid?'calCache:'+NUBE.uid:'';
function guardaCal(){const k=cajon(),t=dom(hoy());if(k)try{localStorage.setItem(k,JSON.stringify([...sems].filter(([s])=>s>=mas(t,-35)&&s<=mas(t,21))))}catch{}}
function abreCal(){const k=cajon();if(k)try{for(const[s,v]of JSON.parse(localStorage.getItem(k)||'[]'))if(!sems.has(s))sems.set(s,v)}catch{}}
function avisoCal(f){const c=sems.get(dom(f||hoy()));if(gErr){if(!c)return `<div class="cg"><span>No pude traer tu Google Calendar: ${esc(gErr)}.</span><button data-re>Reintentar</button></div>`;
    const d=new Date(c.at);return `<div class="cg"><span>Tu Google Calendar está como a las ${hora(hm(d))}${iso(d)===hoy()?'':' del '+corto(iso(d))}${/renovar/.test(gErr)?'':', '+esc(gErr)}</span><button data-re>Actualizar</button></div>`}
  return c?'':'<div class="cg" role="status">Trayendo tu Google Calendar…</div>'}
const vac=(a,b)=>`<div class="vac"><svg viewBox="0 0 150 110" aria-hidden="true"><ellipse cx="75" cy="102" rx="52" ry="6" fill="#d9e7ed"/><rect x="38" y="12" width="74" height="86" rx="14" fill="#fff" stroke="#c3d8e1" stroke-width="3"/><rect x="58" y="5" width="34" height="14" rx="7" fill="#0e3a4d"/><circle cx="75" cy="58" r="22" fill="#d3165f"/><path d="m65 58 7.500 7.500L86 51" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg><strong>${a}</strong>${b}</div>`;
let foco=null,fd='';// fd: día elegido en la pantalla principal; vacío es hoy
const delDia=f=>[...del(f),...calDe(f)].sort(orden);
function barraDia(){const t=hoy(),f=fd||t,b=$('f-tx');b.textContent=f===t?'Hoy, '+corto(f):f===mas(t,-1)?'Ayer, '+corto(f):f===mas(t,1)?'Mañana, '+corto(f):cap(fmt(f,{weekday:'short',day:'numeric',month:'short'}));
  const i=$('f-in');i.min=mas(t,-90);i.max=mas(t,365);if(document.activeElement!==i||!i.value)i.value=f;$('f-an').disabled=f<=i.min;$('f-si').disabled=f>=i.max;$('f-hoy').hidden=!fd;$('seg').hidden=!!fd}
function pintarDia(){const f=fd,t=hoy();traer(f,f);const o=delDia(f),si=o.filter(x=>hecho(x,f)),no=o.filter(x=>!hecho(x,f)),n=no.length,pas=f<t;
  $('fecha').textContent=cap(largo(f));$('frase').textContent=n?(pas?(n===1?'Quedó 1 sin cerrar':'Quedaron '+n+' sin cerrar'):n===1?'Tienes 1 por hacer':'Tienes '+n+' por hacer'):o.length?'Día cerrado':'Nada ese día';
  $('av').textContent=si.length+'/'+o.length;$('arco').style.strokeDashoffset=289*(1-(o.length?si.length/o.length:0));$('sig').hidden=true;foco=null;
  pon(avisoCal(f)+(n?`<h2>${pas?'Sin cerrar':'Por hacer'}</h2>`+no.map(x=>fila([x,f])).join('')+(pas&&n>1?`<button class="big" data-todo="${f}">Marcar los ${n} como OK</button>`:'')+`<button class="big s" data-mo="${f}">Pasar a otro día</button>`:'')+(si.length?'<h2>OK</h2>'+si.map(x=>fila([x,f])).join(''):'')+(o.length?'':vac('Sin pendientes','No hay nada para ese día.')))}
const elige=f=>{fd=!f||f===hoy()?'':f;pintar()};
$('f-an').onclick=()=>elige(mas(fd||hoy(),-1));$('f-si').onclick=()=>elige(mas(fd||hoy(),1));$('f-hoy').onclick=()=>elige('');
$('f-in').onchange=e=>{const v=e.target.value,i=e.target;i.blur();elige(v&&v>=i.min&&v<=i.max?v:'')};$('f-in').onclick=e=>{try{e.target.showPicker()}catch{}};
function cerrarDia(f){const no=delDia(f).filter(x=>!hecho(x,f)),mios=no.filter(x=>!x.cal),cal=no.filter(x=>x.cal);if(!listo||!db)return toast('Tu lista todavía está cargando.');
  const cambia=()=>{mios.forEach(x=>marcar(x.id,f));if(mios.length)salvar();cal.forEach(x=>marcarCal(x.id,f))};cambia();toast(no.length+' marcados como OK',()=>{mios.filter(x=>items.has(x.id)&&hecho(items.get(x.id),f)).forEach(x=>marcar(x.id,f));if(mios.length)salvar();cal.filter(x=>okCal(x.id.slice(2))).forEach(x=>marcarCal(x.id,f))})}
function pintarHoy(){if(!listo){$('frase').textContent='Cargando tu lista';$('fecha').textContent=cap(largo(hoy()));$('hola').textContent='Hola'+NUBE.nombre;$('av').textContent='–';return}const t=hoy();if(fd===t)fd='';barraDia();pintarCk();traer(desdeAuto()<t?desdeAuto():mas(t,-1),mas(t,SEM2));if(fd){const hr=new Date().getHours();$('hola').textContent=fd<t?'Día pasado':'Día que viene';return pintarDia()}const g=grupos(),ok=g.ok(t),n=g.lev.length,tot=n+ok.length,hr=new Date().getHours(),at=g.lev.filter(([x])=>!x.cal&&!x.repite&&x.fecha<t).length;
  $('hola').textContent=hr<12?'Buenos días'+NUBE.nombre:hr<19?'Buenas tardes'+NUBE.nombre:'Buenas noches'+NUBE.nombre;$('fecha').textContent=cap(largo(t));
  $('frase').textContent=!n?(ok.length?'Todo al día':'Hoy estás libre'):n===1?'Te falta 1 por levantar':'Te faltan '+n+' por levantar';
  $('av').textContent=ok.length+'/'+tot;$('arco').style.strokeDashoffset=289*(1-(tot?ok.length/tot:0));
  $('k1').textContent=n;$('k2').textContent=g.pen.length;$('k3').textContent=ok.length;
  const ya=new Date(),fut=g.lev.filter(([x])=>x.hora&&dt(t,x.hora)>ya&&(x.repite||x.fecha===t)).sort((a,b)=>a[0].hora.localeCompare(b[0].hora))[0];foco=fut||g.lev[0]||null;
  $('sig').hidden=!foco;if(foco){$('s1').textContent=fut?'Lo siguiente, '+hora(foco[0].hora):at?'Empieza por lo atrasado':'Empieza por aquí';$('s2').textContent=foco[0].titulo}
  document.querySelectorAll('.seg button').forEach(b=>b.setAttribute('aria-selected',b.dataset.v===vista));
  let h='';
  const ay=mas(t,-1),na=delDia(ay).filter(x=>!hecho(x,ay)).length;
  if(vista==='lev')h=(na?`<div class="cg"><span>${na===1?'Ayer quedó 1 sin cerrar':'Ayer quedaron '+na+' sin cerrar'}.</span><button data-ay>Ver ayer</button></div>`:'')+(g.lev.length?'<h2>Para hoy</h2>'+g.lev.map(fila).join(''):vac(ok.length?'Terminaste todo':'Nada por levantar','Toca el micrófono y dime qué sigue.'));
  if(vista==='pen'){let u;h=g.pen.map(p=>{const k=p[0].fecha?p[1]:'',s=k===u?'':`<h2>${k?(k===mas(t,1)?'Mañana':cap(largo(k))):'Sin fecha'}</h2>`;u=k;return s+fila(p)}).join('')||vac('Agenda libre','Lo que agendes para otro día aparece aquí.')}
  if(vista==='ok'){for(let i=0;i<=30;i++){const f=mas(t,-i),o=g.ok(f);if(o.length)h+=`<h2>${i?i===1?'Ayer':cap(largo(f)):'Hoy'}</h2>`+o.map(fila).join('')}h=h||vac('Aún no hay OK','Aquí queda todo lo que vas terminando.')}
  pon((vista==='ok'?'':avisoCal())+h)}
const pon=h=>{if($('lista').dataset.h!==h){$('lista').innerHTML=h;$('lista').dataset.h=h}};
// Todo lo de un día, con hora primero en orden.
const del=f=>[...items.values()].filter(x=>toca(x,f)).sort((a,b)=>(a.hora||'99').localeCompare(b.hora||'99'));
// Reuniones de Google Calendar: solo se leen, se guardan en memoria por semana (empieza en domingo).
let cv='mes',gErr='',gCar=0;try{cv=localStorage.getItem('vistaCal')||'mes'}catch{}if(!['agenda','dia','semana','mes'].includes(cv))cv='mes';
const sems=new Map(),pidiendo=new Set(),FER='es.pe#holiday@group.v.calendar.google.com',dom=f=>mas(f,-dt(f).getDay()),hm=d=>p2(d.getHours())+':'+p2(d.getMinutes()),chico=()=>innerWidth<700;
const https=u=>typeof u==='string'&&u.startsWith('https://')?u:'';
function limpia(e,fer){if(!e||e.status==='cancelled'||!e.start)return null;const x={id:String(e.id),no:['birthday','workingLocation','outOfOffice'].includes(e.eventType),base:e.recurringEventId||e.id,titulo:String(e.summary||'(Sin título)').trim(),fer,mia:/(?:Mis pendientes|Mis pendientes)[^]*https:\/\//.test(e.description||'')||/^Aviso de prueba de /.test(e.description||'')||/^(Revisar mis pendientes|Cierre del día: marca lo que ya está OK)$/i.test(String(e.summary||'').trim()),lugar:String(e.location||''),url:https(e.conferenceUrl)||https(e.conferenceData&&e.conferenceData.videoEntryPoint&&e.conferenceData.videoEntryPoint.uri),link:https(e.htmlLink),hora:'',fin:''};
  const yo=(e.attendees||[]).find(a=>a.self);x.resp=yo?yo.responseStatus:'';
  if(e.start.date){x.f0=e.start.date;x.f1=e.end&&e.end.date>e.start.date?mas(e.end.date,-1):x.f0}
  else{const a=new Date(e.start.dateTime),b=new Date(e.end&&e.end.dateTime||a);if(isNaN(a))return null;x.f0=iso(a);x.hora=hm(a);x.f1=iso(new Date(Math.max(a,b-1)));x.fin=hm(b)}return x}
async function leer(id,a,b,fer,fondo){const o=[];let tok='';for(let i=0;i<25;i++){const r=await cal('list_events',{...(fondo?{fondo}:{}),...(id?{calendarId:id}:{}),startTime:a+'T00:00:00',endTime:b+'T00:00:00',timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone,pageSize:100,orderBy:'startTime',...(tok?{pageToken:tok}:{})});
    if(!r||typeof r!=='object')throw{code:'forma'};for(const e of r.events||[]){const x=limpia(e,fer);if(x)o.push(x)}tok=r.nextPageToken;if(!tok)return o}throw{code:'forma'}}
let forzar=false;
async function traer(a,b){if(gErr)return;const f=[];for(let s=dom(a);s<=b;s=mas(s,7)){const c=sems.get(s);if(!pidiendo.has(s)&&(!c||Date.now()-c.at>300000))f.push(s)}if(!f.length)return;
  // En segundo plano nunca abre la ventana de Google; eso solo pasa al tocar Actualizar o el calendario.
  const fondo=!!window.NUBE&&menu!=='cal'&&!forzar;forzar=false;const ini=f[0],fin=mas(f[f.length-1],7);f.forEach(s=>pidiendo.add(s));gCar++;
  try{const ev=await leer('',ini,fin,false,fondo),fe=await leer(FER,ini,fin,true,fondo).catch(e=>{console.error(e);return[]});
    for(const s of f)sems.set(s,{at:Date.now(),ev:[...fe,...ev].filter(x=>x.f0<mas(s,7)&&x.f1>=s)});guardaCal()}
  catch(e){console.error(e);gErr=porque(e);if(ERR[e&&e.code]&&!window.NUBE)sems.clear()}
  f.forEach(s=>pidiendo.delete(s));gCar--;pintar()}
const gdel=f=>{const c=sems.get(dom(f));if(!c)return[];const m=new Set([...evs.values(),D.aviso.eventId,D.aviso.cierreEventId]);return c.ev.filter(x=>x.f0<=f&&x.f1>=f&&!x.mia&&!m.has(x.base)&&!m.has(x.id))};
const gid=id=>{for(const c of sems.values()){const x=c.ev.find(e=>e.id===id);if(x)return x}const m=marcas.get(id);if(m)return{id,base:id,titulo:m.titulo,hora:m.hora,fin:'',f0:m.fecha,f1:m.fecha,fer:false,no:false,resp:'',lugar:'',url:'',link:''}};
// Un día completo: pendientes y reuniones con la misma forma. h vacía = todo el día.
const todo=f=>[...gdel(f).map(g=>({g,t:g.titulo,h:g.f0===f?g.hora:g.hora?'00:00':'',fin:g.hora?(g.f1===f?g.fin==='00:00'?'24:00':g.fin:'24:00'):'',c:g.fer?'x-f':okCal(g.id)?'x-ok':g.resp==='declined'?'x-n':g.resp==='needsAction'||g.resp==='tentative'?'x-i':'x-g'})),...pasados(f).map(g=>({g,t:g.titulo,h:g.hora,fin:'',c:okCal(g.id)?'x-ok':'x-p'})),...del(f).map(x=>({x,t:x.titulo,h:x.hora||'',c:hecho(x,f)?'x-ok':'x-p'}))].sort((a,b)=>a.h.localeCompare(b.h)||(a.g&&a.g.fer?0:a.x?1:2)-(b.g&&b.g.fer?0:b.x?1:2));
const ficha=(o,st,pre)=>`<button class="cp ${o.c}" ${o.g?'data-g':'data-ed'}="${esc((o.g||o.x).id)}" title="${esc((o.h?hora(o.h)+', ':'')+o.t)}"${st?` style="${st}"`:''}>${pre&&o.h?hora(o.h)+' ':''}${esc(o.t)}</button>`;
const reu=o=>{const g=o.g;return `<button class="re ${o.c}" data-g="${esc(g.id)}"><b>${esc(g.titulo)}</b><span>${g.fer?'Feriado o celebración':(g.fin&&o.c!=='x-p'&&g.f0===g.f1?'Hasta las '+hora(g.fin)+' · ':'')+(o.c==='x-ok'?'OK':o.c==='x-p'?'Pasado a este día':o.c==='x-i'?'Sin confirmar':o.c==='x-n'?'La rechazaste':'Google Calendar')}</span></button>`};
function lista(f,ahora){const o=todo(f),ah=hm(new Date()),l=x=>x.g?reu(x):fila([x.x,f]);let h='',puesto=!ahora,sin=o.filter(x=>!x.h),con=o.filter(x=>x.h);
  if(sin.length)h+=(ahora||cv==='dia'?'<h2>Todo el día</h2>':'')+sin.map(l).join('');const linea=`<div class="aho">Ahora, ${hora(ah)}</div>`;if(sin.length&&con.length&&cv==='dia')h+='<h2>Por hora</h2>';
  for(const x of con){if(!puesto&&x.h>ah){h+=linea;puesto=true}const[q,...z]=hora(x.h).split(/\s/);h+=`<div class="ho"><time>${q}<small>${z.join(' ')}</small></time>${l(x)}</div>`}
  if(!puesto&&con.length)h+=linea;return h}
const nomDia=f=>f===hoy()?'Hoy, '+largo(f):f===mas(hoy(),1)?'Mañana, '+largo(f):cap(largo(f)),ds=f=>fmt(f,{weekday:'short'}).replace('.','')+'.';
const corto=f=>fmt(f,{day:'numeric',month:'short'});
function vMes(a){const t=hoy();let h='<div class="me">';for(let i=0;i<7;i++)h+=`<small class="${dt(t).getDay()===i&&t.slice(0,7)===mesv?'hoy':''}">${ds(mas(a,i))}</small>`;
  for(let i=0;i<42;i++){const f=mas(a,i),o=todo(f).sort((p,q)=>(p.g?p.g.fer?0:2:1)-(q.g?q.g.fer?0:2:1)),n=o.length>4?3:4;
    h+=`<div class="ce ${f.slice(0,7)!==mesv?'otro':''}" data-d="${f}"><button class="nu ${f===t?'hoy':''}" data-d="${f}" aria-label="${largo(f)}, ${o.length} ${o.length===1?'actividad':'actividades'}">${+f.slice(8)}</button>${o.slice(0,n).map(x=>ficha(x)).join('')}${o.length>n?`<span class="nm">${o.length-n} más</span>`:''}</div>`}
  return h+'</div>'}
function vSem(a){const t=hoy(),d=[...Array(7)].map((_,i)=>{const f=mas(a,i);return{f,o:todo(f)}});
  if(chico())return d.map(({f,o})=>`<div class="sm" data-d="${f}"><button data-d="${f}" class="${f===t?'hoy':''}" aria-label="${largo(f)}">${ds(f)}<b>${+f.slice(8)}</b></button><div>${o.map(x=>ficha(x,'',1)).join('')||'<p>Libre</p>'}</div></div>`).join('');
  const mn=h=>+h.slice(0,2)*60+ +h.slice(3),A=56;let h0=8,h1=19;for(const{o}of d)for(const x of o)if(x.h){x.a=mn(x.h);x.b=Math.max(x.a+30,x.fin?mn(x.fin):0);h0=Math.min(h0,x.a/60|0);h1=Math.max(h1,Math.ceil(x.b/60))}h1=Math.min(24,h1);
  let h='<div class="se"><span></span>'+d.map(({f})=>`<button class="sc ${f===t?'hoy':''}" data-d="${f}" aria-label="${largo(f)}">${ds(f)}<b>${+f.slice(8)}</b></button>`).join('')+'<span></span>'+d.map(({o})=>`<div class="td">${o.filter(x=>!x.h).map(x=>ficha(x)).join('')}</div>`).join('');
  h+=`<div class="hs" style="height:${(h1-h0)*A}px">`;for(let i=h0+1;i<h1;i++)h+=`<span style="top:${(i-h0)*A}px">${hora(p2(i)+':00').replace(':00','')}</span>`;h+='</div>';
  for(const{f,o}of d){h+=`<div class="co" data-d="${f}">`;let g=[],fin=-1;const sale=()=>{const cols=[];for(const x of g){let k=cols.findIndex(e=>e<=x.a);if(k<0)k=cols.length;cols[k]=x.b;x.k=k}for(const x of g)h+=ficha(x,`top:${(x.a/60-h0)*A+1}px;height:${(Math.min(x.b,h1*60)-x.a)/60*A-2}px;left:${x.k/cols.length*100}%;width:${100/cols.length}%`);g=[]};
    for(const x of o.filter(x=>x.h)){if(x.a>=fin)sale();g.push(x);fin=Math.max(g.length>1?fin:0,x.b)}sale();
    if(f===t){const m=mn(hm(new Date()))/60;if(m>=h0&&m<=h1)h+=`<i class="ya" style="top:${(m-h0)*A}px"></i>`}h+='</div>'}
  return h+'</div>'}
function pintarCal(){const t=hoy();if(!dia)dia=t;mesv=dia.slice(0,7);let a,b,h='',ti;
  if(cv==='mes'){a=dom(mesv+'-01');b=mas(a,41);ti=cap(fmt(mesv+'-01',{month:'long'}))+' de '+mesv.slice(0,4)}
  else if(cv==='semana'){a=dom(dia);b=mas(a,6);ti=corto(a)+' al '+corto(b)}
  else if(cv==='agenda'){a=dia;b=mas(a,13);ti=corto(a)+' al '+corto(b)}
  else{a=b=dia;ti=cap(fmt(dia,{weekday:'short',day:'numeric',month:'long'}))}
  $('c-mes').textContent=ti;document.querySelectorAll('[data-cv]').forEach(x=>x.setAttribute('aria-selected',x.dataset.cv===cv));traer(a,b);
  if(gErr)h+=avisoCal();
  else{let falta=false;for(let s=dom(a);s<=b;s=mas(s,7))falta=falta||!sems.has(s);if(falta)h+='<div class="cg" role="status">Trayendo tus reuniones de Google Calendar…</div>'}
  if(cv==='mes')h+=vMes(a);else if(cv==='semana')h+=vSem(a);
  else if(cv==='dia'){const l=lista(dia,dia===t);h+=`<div class="cl"><h2>${nomDia(dia)}</h2>${l||vac('Día libre','Toca el micrófono y dime qué agendar.')}</div>`}
  else{let l='';for(let i=0;i<14;i++){const f=mas(a,i),x=lista(f,f===t);if(x)l+=`<h2>${nomDia(f)}</h2>`+x}h+=`<div class="cl">${l||vac('Agenda libre','No hay nada en estas dos semanas.')}</div>`}
  if(cv==='mes'||cv==='semana')h+='<div class="le"><span><i class="x-p"></i>Tu pendiente</span><span><i class="x-ok"></i>Pendiente OK</span><span><i class="x-g"></i>Reunión</span><span><i class="x-i"></i>Reunión sin confirmar</span><span><i class="x-f"></i>Feriado</span></div>';
  pon(h)}
function verReu(id){const g=gid(id);if(!g)return;$('g-t').textContent=g.titulo;const cu=g.hora?(g.f0===g.f1?cap(largo(g.f0))+(g.fin?', de '+hora(g.hora)+' a '+hora(g.fin):', '+hora(g.hora)):'Desde '+largo(g.f0)+', '+hora(g.hora)+', hasta '+largo(g.f1)+', '+hora(g.fin)):cap(largo(g.f0))+(g.f1>g.f0?' al '+largo(g.f1):', todo el día');
  const hc=okCal(id),mm=marcas.get(id)||{};$('g-d').innerHTML=`<p>${cu}</p>${mm.a?`<p>En tu lista lo pasaste al ${largo(mm.a)}.</p>`:''}${g.lugar?`<p style="color:var(--soft)">${esc(g.lugar)}</p>`:''}${cuenta(g)?`<button class="big" data-mk="${esc(id)}">${hc?'Volver a pendiente':'Marcar OK'}</button>${hc?'':`<button class="big" data-mo1="${esc(id)}">Pasar a otro día</button>`}`:''}${g.url?`<a class="big s" target="_blank" rel="noopener noreferrer" href="${esc(g.url)}">Entrar a la reunión</a>`:''}${g.link?`<a class="big s" target="_blank" rel="noopener noreferrer" href="${esc(g.link)}">Abrir en Google Calendar</a>`:''}`;abre('d-ev')}
const diaDe=g=>(marcas.get(g.id)||{}).a||(g.f0>hoy()?g.f0:g.f1<hoy()?g.f1:hoy());
$('g-d').onclick=e=>{const b=e.target.closest('[data-mk],[data-mo1]');if(b){const g=gid(b.dataset.mk||b.dataset.mo1);$('d-ev').close();if(!g)return;const f=diaDe(g);b.dataset.mk?alternar('g:'+g.id,f):abreMover([deCal(g,f)],f)}};
const marcaDe=(g,m,o)=>({titulo:g.titulo.slice(0,200),fecha:o,hora:g.hora,hechoEl:'',b:(m&&m.b)||g.base});
const copia=(y,de,a)=>({titulo:y.titulo,fecha:a,hora:y.hora||'',repite:'',antes:y.antes||0,nota:y.nota||'',hecho:false,hechoEl:'',hechos:{},pospuesto:0,creado:new Date().toISOString(),orig:de,serie:y.id});
// Una rutina que ya toca ese día no se duplica.
function yaToca(x,a){if(x.cal){const k=x.id.slice(2),b=(marcas.get(k)||{}).b||x.g.base;return calDe(a).some(y=>y.g.base===b||y.id===x.id)}if(x.repite)return toca(x,a);const s=x.serie&&items.get(x.serie);return!!(s&&s.repite&&toca(s,a))}
// Lo que no se cerró pasa solo a hoy, desde el 31 de diciembre. Antes de escribir mira lo último guardado, por si se cerró en otro equipo.
const AUTO='2026-12-31',mudos=new Set(),callar=id=>{mudos.add(id);setTimeout(()=>mudos.delete(id),20000)},desdeAuto=()=>{const m=mas(hoy(),-14);return m>AUTO?m:AUTO};let srvP=false,srvM=false,pasando=false,espera=0;
async function pasaAuto(){const t=hoy(),xs=[];if(pasando||!srvP||!srvM||!db||document.hidden||navigator.onLine===false||pend.size||Date.now()<espera)return;
  for(let f=mas(t,-90)>AUTO?mas(t,-90):AUTO;f<t;f=mas(f,1)){for(const x of del(f))if(!hecho(x,f)&&!yaToca(x,t))xs.push([x,f]);if(sems.has(dom(f))&&sems.has(dom(t)))for(const x of calDe(f))if(!x.hecho&&!yaToca(x,t))xs.push([x,f])}
  if(!xs.length)return;pasando=true;let n=0;
  try{for(const[x,f]of xs){
    if(x.cal){const k=x.id.slice(2),ref=db.doc('calendario/'+k),s=await ref.get(),m=s.exists?s.data():null;if(m&&(m.hechoEl||(m.a||'')>=t))continue;await ref.set({...marcaDe(x.g,m,m?m.fecha:x.g.hora?x.g.f0:f),a:t})}
    else{const ref=db.doc('pendientes/'+x.id),s=await ref.get();if(!s.exists)continue;const y=s.data();callar(x.id);
      if(y.repite){if((y.hechos||{})[f])continue;const id=x.id+'-'+f;callar(id);await db.doc('pendientes/'+id).set({...copia({...y,id:x.id},f,t),eventId:'',clave:'',avisoError:''});await ref.update({hechos:{...y.hechos,[f]:'mov'}});if(y.hora)sync(id)}
      else{if(y.hecho||y.fecha!==f)continue;await ref.update({fecha:t,orig:y.orig||f,pospuesto:0});if(y.hora)sync(x.id)}}
    n++}}catch(e){console.error(e);espera=Date.now()+600000}
  pasando=false;pintar();if(n)toast(n===1?'1 pendiente sin cerrar pasó a hoy':n+' pendientes sin cerrar pasaron a hoy')}
// Pasar pendientes de un día a otro. Lo de Google Calendar cambia de día solo en esta app.
function mover(xs,de,a){if(!listo||!db){toast('Tu lista todavía está cargando.');return}const v=new Map(),mc=new Map();let n=0,rut=0;
  for(const x of xs){if(x.cal){const k=x.id.slice(2),m=marcas.get(k),g=gid(k);if(!g)continue;if(yaToca(x,a)){rut++;continue}
      mc.set(k,m);const o=m?m.fecha:g.hora?g.f0:de,q=marcaDe(g,m,o);ponMarca(k,a===o?null:{...q,a});n++}
    else{const y=items.get(x.id);if(!y)continue;if(y.repite){if(yaToca(y,a)){rut++;continue}const id=y.id+'-'+de;v.set(y.id,y);v.set(id,items.get(id)||null);items.set(id,ajusta({id,...copia(y,de,a)}));cambiar(y.id,{hechos:{...y.hechos,[de]:'mov'}})}else{if(yaToca(y,a)){rut++;continue}v.set(y.id,y);cambiar(y.id,{fecha:a,orig:y.orig||y.fecha||''})}n++}}
  for(const id of v.keys())callar(id);if(v.size&&!salvar())return;const d=a===hoy()?'hoy':a===mas(hoy(),1)?'mañana':'el '+largo(a),r=rut?(rut===1?'1 rutina ya toca':rut+' rutinas ya tocan')+' ese día: ciérrala'+(rut===1?'':'s')+' aquí.':'';
  toast(n?(n===1?'1 pendiente pasado':n+' pendientes pasados')+(' a '+d).replace(' a el ',' al ')+'. '+r:r,n?()=>{for(const[id,y]of v)y?items.set(id,y):items.delete(id);if(v.size)salvar();for(const[k,m]of mc)ponMarca(k,m)}:null)}
let mv=null;
function abreMover(xs,de){if(!xs.length)return;const t=hoy();mv={xs,de};$('m-l').innerHTML=xs.map((x,i)=>`<label><input type="checkbox" value="${i}" checked><span>${esc(x.titulo)}${x.hora?`<small>${hora(x.hora)}</small>`:''}</span></label>`).join('');
  $('m-f').min=t;$('m-f').value=de<t?t:mas(de,1);chips();abre('d-mov')}
const chips=()=>{const v=$('m-f').value;$('m-h').setAttribute('aria-pressed',v===hoy());$('m-m').setAttribute('aria-pressed',v===mas(hoy(),1))};
$('m-h').onclick=()=>{$('m-f').value=hoy();chips()};$('m-m').onclick=()=>{$('m-f').value=mas(hoy(),1);chips()};$('m-f').onchange=chips;
$('f-mov').onsubmit=e=>{e.preventDefault();const a=$('m-f').value,xs=[...document.querySelectorAll('#m-l input:checked')].map(i=>mv.xs[i.value]);if(!a)return $('m-f').focus();if(!xs.length)return toast('Elige al menos un pendiente.');$('d-mov').close();if(a===mv.de)return toast('Ya está en ese día.');mover(xs,mv.de,a)};
// Hoja «Pendientes por fecha»: una tarjeta por día, desde el 30 de diciembre.
const INI='2026-12-30',abto=new Map(),llano=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');let lf='todos',viejos=false;
function pintarLis(){const t=hoy(),ini=INI>mas(t,-30)?INI:mas(t,-30),fin=mas(t,SEM2),q=llano($('l-q').value.trim());traer(ini,fin);let at=0,hy=0,ce=0,oc=0,h='';
  const vale=(x,f)=>(lf==='todos'||(lf==='cerrados')===hecho(x,f))&&(!q||llano(x.titulo+' '+(x.nota||'')).includes(q));
  const carta=(f,o,nom)=>{const si=o.filter(x=>hecho(x,f)).length,n=o.length-si,pas=f<t&&nom!=='Sin fecha',ve=o.filter(x=>vale(x,f)),fil=q||lf!=='todos';if(fil&&!ve.length)return'';if(!o.length&&pas)return'';
    if(pas&&!n&&!fil&&!viejos&&f<mas(t,-7)){oc++;return''}
    const k=nom||f,ab=fil||(abto.has(k)?abto.get(k):f===t||(pas&&n>0)),ti=nom||cap(fmt(f,{weekday:'long',day:'numeric',month:'short'}))+(f===t?', hoy':f===mas(t,-1)?', ayer':f===mas(t,1)?', mañana':'');
    return `<details class="di" data-k="${k}"${ab?' open':''}><summary><span>${ti}</span><em class="${!n?'si':pas?'no':''}">${!o.length?'Sin pendientes':n?n+(pas?' sin cerrar':' por hacer'):'Todo cerrado'}</em></summary>${o.length&&!nom?`<div class="av"><i style="width:${si/o.length*100}%"></i></div><p>${si} de ${o.length} cerrados</p>`:''}${ve.map(x=>fila([x,f])).join('')||'<p>Nada para este día.</p>'}${n&&!fil?`<div class="ac">${f<=t&&!nom?`<button data-todo="${f}">Cerrar todo</button>`:''}${pas?`<button data-mh="${f}">Pasar a hoy</button>`:''}<button data-mo="${nom?'':f}">Pasar a otro día</button></div>`:''}</details>`};
  for(let f=ini;f<=fin;f=mas(f,1)){const o=delDia(f),si=o.filter(x=>hecho(x,f)).length;ce+=si;if(f<t)at+=o.length-si;if(f===t)hy=o.length-si;h+=carta(f,o)}
  const sf=[...items.values()].filter(x=>!x.fecha&&!x.repite&&!x.hecho);if(sf.length)h+=carta(t,sf,'Sin fecha');
  $('l1').textContent=at;$('l2').textContent=hy;$('l3').textContent=ce;document.querySelectorAll('[data-lf]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.lf===lf));
  h=avisoCal()+(oc?`<button class="esc" data-vj>Ver ${oc===1?'1 día cerrado anterior':oc+' días cerrados anteriores'}</button>`:'')+(h||'<div class="cg">No hay pendientes con ese filtro.</div>');
  if($('l-lis').dataset.h!==h){$('l-lis').innerHTML=h;$('l-lis').dataset.h=h}}
$('l-q').oninput=()=>pintarLis();$('l-fi').onclick=e=>{const b=e.target.closest('[data-lf]');if(b){lf=b.dataset.lf;pintarLis()}};
// Dashboard: todo sale del mismo periodo y los mismos filtros. Un día cuenta desde el 30 de diciembre.
const T={p:'semana',a:'',d1:'',d2:'',o:'todos',k:'',s:''};
function rango(){const t=hoy(),a=T.a||t;let x,y;if(T.p==='dia')x=y=a;else if(T.p==='semana'){x=dom(a);y=mas(x,6)}else if(T.p==='mes'){x=a.slice(0,7)+'-01';const d=dt(x);d.setMonth(d.getMonth()+1);y=mas(iso(d),-1)}else{x=T.d1||t;y=T.d2||x;if(y<x)[x,y]=[y,x];if(mas(x,91)<y)y=mas(x,91)}
  return[x<INI?INI:x,y<INI?INI:y]}
const nomP=(x,y)=>x===y?(x===hoy()?'Hoy, ':'')+(x===hoy()?largo(x):cap(largo(x))):T.p==='mes'?cap(fmt(y,{month:'long'}))+' de '+y.slice(0,4):corto(x)+' al '+corto(y);
function pintarTab(){const t=hoy(),[a,b]=rango();traer(dom(t),mas(t,SEM2));traer(a,b);
  let falta='';for(let f=dom(a);f<=b;f=mas(f,7))if(!sems.has(f))falta=falta||f;
  const dias=[];for(let f=a;f<=b;f=mas(f,1))dias.push({f,o:delDia(f)});
  const orig=x=>T.o==='todos'||(T.o==='cal')===!!x.cal,tip=x=>!T.k||tipoX(x)===T.k,cu=g=>dias.reduce((n,d)=>n+d.o.filter(x=>g(x)&&tip(x)).length,0);
  const nO={todos:cu(()=>1),mios:cu(x=>!x.cal),cal:cu(x=>x.cal)},ti={};
  for(const d of dias){const v=d.o.filter(orig);for(const x of v){const k=ti[tipoX(x)]??={n:0,ok:0};k.n++;if(hecho(x,d.f))k.ok++}d.v=v.filter(tip);d.ok=d.v.filter(x=>hecho(x,d.f)).length;const r=d.v.length-d.ok;d.at=d.f<t?r:0;d.ph=d.f<t?0:r}
  const su=k=>dias.reduce((n,d)=>n+d[k],0),ok=su('ok'),at=su('at'),ph=su('ph'),tot=ok+at+ph,pc=tot?Math.round(ok/tot*100):0;
  $('t-per').textContent=nomP(a,b);$('t1').textContent=ok;$('t1').nextSibling.textContent=ok===1?'cerrado':'cerrados';$('t2').textContent=at;$('t3').textContent=ph;$('t-pc').textContent=pc+'%';$('arco2').style.strokeDashoffset=289*(1-pc/100);
  $('t-an').disabled=a<=INI;$('t-nav').hidden=T.p==='fechas';$('t-fe').hidden=T.p!=='fechas';$('t-hoy').hidden=!T.a;
  document.querySelectorAll('[data-tp]').forEach(e=>e.setAttribute('aria-pressed',e.dataset.tp===T.p));document.querySelectorAll('[data-to]').forEach(e=>{e.setAttribute('aria-pressed',e.dataset.to===T.o);e.lastElementChild.textContent=nO[e.dataset.to]});
  // Más de un mes se junta por semanas para que las barras se lean.
  let g=dias.map(d=>({...d,h:d.f}));if(dias.length>31){g=[];for(const d of dias){const u=g[g.length-1];if(u&&dom(u.f)===dom(d.f)){u.h=d.f;for(const k of['ok','at','ph'])u[k]+=d[k]}else g.push({...d,h:d.f})}}
  const m=Math.max(1,...g.map(d=>d.ok+d.at+d.ph)),n=g.length,sel=g.find(d=>d.f<=T.s&&T.s<=d.h)||g.find(d=>d.f<=t&&t<=d.h)||g.reduce((p,d)=>d.ok+d.at+d.ph>p.ok+p.at+p.ph?d:p,g[0]),may=dias.reduce((p,d)=>d.ph>p.ph?d:p,dias[0]);
  const nom=f=>f===t?'hoy':f===mas(t,1)?'mañana':n>7?'el '+largo(f).replace(',',''):'el '+fmt(f,{weekday:'long'}),txt=d=>[[d.ok,d.ok===1?'cerrado':'cerrados'],[d.at,'sin cerrar'],[d.ph,'por hacer']].filter(x=>x[0]).map(x=>x.join(' ')).join(', ')||'Sin pendientes',nd=d=>d.f===d.h?cap(largo(d.f)):corto(d.f)+' al '+corto(d.h);
  const ej=(d,i)=>n<=7?(d.f===t?'Hoy':cap(fmt(d.f,{weekday:'short'}).slice(0,3)))+`<small>${+d.f.slice(8)}</small>`:dias.length>31?(i%Math.ceil(n/5)?'':corto(d.f)):d.f===t||i%5===0&&Math.abs(dias.findIndex(q=>q.f===t)-i)>1||i%5===0&&!dias.some(q=>q.f===t)?+d.f.slice(8):'';
  const seg=(c,v)=>v?`<i class="${c}" style="height:${Math.max(5,v/m*120)}px"></i>`:'';
  const gra=dias.length<2?'':`<div class="ca"><h2>${ph?'Tu día con más por hacer es '+nom(may.f):at?'Te '+(at===1?'quedó 1':'quedaron '+at)+' sin cerrar':ok?'Todo cerrado':'Periodo despejado'}</h2><p>${dias.length>31?'Pendientes por semana':'Pendientes por día'}</p><div class="gr${n>7?' mu':''}" style="grid-template-columns:repeat(${n},minmax(0,1fr))">${g.map((d,i)=>{const q=d.ok+d.at+d.ph;return `<button data-ds="${d.f}" aria-pressed="${d===sel}" class="${d.f===t?'hoy':''}" aria-label="${nd(d)}: ${txt(d)}" title="${nd(d)}: ${txt(d)}">${n<=14?`<b>${q||''}</b>`:''}<span>${seg('ph',d.ph)}${seg('at',d.at)}${seg('ok',d.ok)}</span><em>${ej(d,i)}</em></button>`}).join('')}</div>
    <div class="ley"><span><i class="ok"></i>Cerrados</span><span><i class="at"></i>Sin cerrar</span><span><i class="ph"></i>Por hacer</span></div><div class="dsl"><span><b>${nd(sel)}</b>${txt(sel)}</span>${sel.f===sel.h?`<button data-ir="${sel.f}">Ver día</button>`:''}</div></div>`;
  const tl=Object.entries(ti).sort((x,y)=>y[1].n-x[1].n),tm=tl.length?tl[0][1].n:1;
  const tip2=tl.length?`<div class="ca"><h2>Por tipo</h2><p>Toca un tipo para ver solo ese</p><div class="tis">${tl.map(([k,v])=>`<button class="ti" data-tk="${k}" aria-pressed="${T.k===k}" aria-label="${TIPO[k]}: ${v.ok} de ${v.n} cerrados">${svgT(k)}<span>${TIPO[k]}</span><span class="tb"><i style="width:${v.n/tm*100}%"><u style="width:${v.ok/v.n*100}%"></u></i></span><b>${v.ok} de ${v.n}</b></button>`).join('')}</div></div>`:'';
  const lis=[];for(const d of dias)if(d.f<t)for(const x of d.v)if(!hecho(x,d.f))lis.push([x,d.f]);if(a===b&&a>=t)for(const x of dias[0].v)if(!hecho(x,a))lis.push([x,a]);
  const pe=lis.length?`<h2>${at?'Sin cerrar en este periodo':'Por hacer'}</h2>`+lis.slice(0,4).map(fila).join('')+(lis.length>4?`<button class="esc" data-vl>Ver los ${lis.length} en Lista</button>`:''):'';
  const h=(falta?avisoCal(falta):avisoCal())+(T.k?`<button class="qf" data-tk="${T.k}">Solo ${TIPO[T.k].toLowerCase()} <span aria-hidden="true">✕</span><span class="oc">Quitar filtro</span></button>`:'')+(tot?gra+tip2+pe:vac('Nada en este periodo',T.k||T.o!=='todos'?'Prueba quitando un filtro.':'Cambia la fecha para ver otros días.')+(T.k?'':''));
  if($('t-in').dataset.h!==h){$('t-in').innerHTML=h;$('t-in').dataset.h=h}}
$('t-fi').onclick=e=>{const p=e.target.closest('[data-tp]'),o=e.target.closest('[data-to]');if(p){T.p=p.dataset.tp;T.a=T.s='';if(T.p==='fechas'&&!T.d1){T.d1=hoy();T.d2=mas(hoy(),6)}$('t-d1').value=T.d1;$('t-d2').value=T.d2}else if(o)T.o=o.dataset.to;else return;pintarTab()};
const mueveT=n=>{const a=T.a||hoy();if(T.p==='mes'){const d=dt(a.slice(0,7)+'-01');d.setMonth(d.getMonth()+n);T.a=iso(d)}else T.a=mas(a,n*(T.p==='dia'?1:7));if(T.a.slice(0,7)===hoy().slice(0,7)&&T.p==='mes'||T.p==='semana'&&dom(T.a)===dom(hoy())||T.a===hoy())T.a='';T.s='';pintarTab()};
$('t-an').onclick=()=>mueveT(-1);$('t-si').onclick=()=>mueveT(1);$('t-hoy').onclick=()=>{T.a=T.s='';pintarTab()};
for(const k of['d1','d2'])$('t-'+k).onchange=e=>{if(e.target.value){T[k]=e.target.value;T.s='';pintarTab()}};
$('t-in').addEventListener('click',e=>{const k=e.target.closest('[data-tk]'),d=e.target.closest('[data-ds]');if(k){T.k=T.k===k.dataset.tk?'':k.dataset.tk;pintarTab()}else if(d){T.s=d.dataset.ds;pintarTab()}else if(e.target.closest('[data-vl]')){lf='sin';ir('lis')}});
// Checklist diario: aparte de los pendientes. Cada tarea vive en 'checklist/' y se marca por día.
const ck=new Map(),DIAS='0123456',BY=['SU','MO','TU','WE','TH','FR','SA'],LD=['D','L','M','M','J','V','S'];let ckListo=false,ckSrv=false,ckDia='',ckEd=null,ckDs='',ckAv={activo:false,hora:'08:00'};
const ckOrden=(a,b)=>(a.hora||'99').localeCompare(b.hora||'99')||(a.creado||'').localeCompare(b.creado||''),ckToca=(x,f)=>f>=iso(new Date(x.creado))&&(x.dias||DIAS).includes(dt(f).getDay()),ckDe=f=>[...ck.values()].filter(x=>ckToca(x,f)).sort(ckOrden);
// Cada tarea se marca por separado en cada sede. Las sedes se pueden cambiar; su clave sale del nombre.
let ckSe='';const SEDES=['Oriente','Sur','Centro'],claveS=s=>llano(s).replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''),sedes=()=>(ckAv.sedes&&ckAv.sedes.length?ckAv.sedes:SEDES).map(n=>({n,k:claveS(n)})),sedesDe=x=>{const v=sedes(),o=v.filter(s=>!x.sedes||!x.sedes.length||x.sedes.includes(s.k));return o.length?o:v};
const ckOk=(x,f,s)=>!!(x.hechos||{})[f+'_'+s],ckUn=(f,s)=>ckDe(f).flatMap(x=>sedesDe(x).filter(z=>!s||z.k===s).map(z=>[x,z.k])),ckHecho=(x,f,s)=>sedesDe(x).filter(z=>!s||z.k===s).every(z=>ckOk(x,f,z.k));
// La primera vez deja puestas las tareas que pidió.
const BASE=['Registro de asistencias','Registro de productividad','Llamar a los líderes de cada sede para validar el ingreso del personal'];let avSrv=false,sembrando=false;
async function siembra(){if(!avSrv||!ckListo||!ckSrv||sembrando||ckAv.sembrado||navigator.onLine===false)return;sembrando=true;try{const r=db.doc('ajustes/checklist'),s=await r.get(),v=s.exists?s.data():{activo:false,hora:'08:00'};if(v.sembrado)return;const t0=dt(hoy(),'00:00').getTime();for(let i=0;i<3;i++)await db.doc('checklist/base-'+(i+1)).set({titulo:BASE[i],hora:'',dias:DIAS,sedes:[],hechos:{},creado:new Date(t0+i).toISOString(),eventId:'',clave:'',avisoError:''});await r.set({...v,sembrado:true})}catch(e){console.error(e);sembrando=false}}
const ckDias=d=>d===DIAS?'Todos los días':d==='12345'?'Lunes a viernes':d==='123456'?'Lunes a sábado':[...'1234560'].filter(n=>d.includes(n)).map(n=>['dom','lun','mar','mié','jue','vie','sáb'][n]).join(', ');
const ckRegla=d=>d===DIAS?'FREQ=DAILY':'FREQ=WEEKLY;BYDAY='+[...d].map(n=>BY[n]).join(',');
function ckProx(d,h){for(let i=0;i<8;i++){const f=mas(hoy(),i);if(d.includes(dt(f).getDay())&&dt(f,h)>new Date())return dt(f,h)}}
const ckMal=e=>{console.error(e);toast('No se guardó. Revisa tu conexión e inténtalo otra vez.')},ckPuede=()=>{if(db&&ckListo)return true;toast('Tu checklist todavía está cargando.');return false};
const ckSync=id=>enCola('c:'+id,async()=>{const ref=db.doc('checklist/'+id),s=await ref.get();if(!s.exists)return;const x=s.data(),k=x.hora?JSON.stringify([x.titulo,x.hora,x.dias]):'';if(x.eventId?k===x.clave:!k){if(x.avisoError)await ref.update({avisoError:''});return}let ev=x.eventId||'';
  try{if(ev){await borrar(ev);ev=''}if(k)ev=await crear(x.titulo,ckProx(x.dias,x.hora),[0],ckRegla(x.dias),'Checklist diario de Mis pendientes: '+URLAPP);if(!(await ref.get()).exists){if(ev)await borrar(ev);return}await ref.update({eventId:ev,clave:k,avisoError:''})}
  catch(e){console.error(e);await ref.update({eventId:ev,clave:'',avisoError:porque(e)}).catch(()=>{});toast('Tarea guardada, pero sin aviso: '+porque(e)+'.')}});
function ckMarca(id,f,s){const x=ck.get(id);if(!x||!ckPuede())return;const v=ckHecho(x,f,s)?false:new Date().toISOString(),a=x.hechos,ca={},h={...a};for(const z of sedesDe(x))if((!s||z.k===s)&&ckOk(x,f,z.k)!==!!v){h[f+'_'+z.k]=v;ca['hechos.'+f+'_'+z.k]=v}ck.set(id,{...x,hechos:h});pintar();db.doc('checklist/'+id).update(ca).catch(e=>{ck.set(id,{...ck.get(id),hechos:a});pintar();ckMal(e)})}
function ckBorra(id){const x=ck.get(id);if(!x||!ckPuede())return;const{id:_,...d}=x;db.doc('checklist/'+id).delete().then(()=>{toast('Eliminado: '+x.titulo,()=>db.doc('checklist/'+id).set({...d,eventId:'',clave:'',avisoError:''}).then(()=>ckSync(id)).catch(ckMal));if(x.eventId)enCola('c:'+id,()=>borrar(x.eventId)).catch(e=>toast('Eliminado, pero su aviso sigue en Google Calendar: '+porque(e)+'.'))}).catch(ckMal)}
// Una tarea por línea, o todas seguidas al hablar. Entiende la hora y los días si los dice.
function ckAgrega(txt){txt=String(txt||'').trim();if(!txt||!ckPuede())return;const nom=sedes().find(s=>new RegExp('\\b'+s.k.replace(/-/g,'\\W+')+'\\b').test(llano(txt))),sd=nom?nom.k:ckSe,ab=ckDe(hoy()).filter(x=>!ckHecho(x,hoy(),sd)).map(x=>({id:x.id,titulo:x.titulo,fecha:hoy(),hora:x.hora,repite:'diario'}));let n=[],ok=[];
  for(const l of txt.split(/\n+/)){const s=l.replace(/^\s*(?:[-*•✓]|\d+[.)])\s+/,'').replace(/^\s*(?:agr[eé]ga(?:r|me)?|añad(?:e|ir|eme|í)|aument(?:a|ar)|pon(?:er|me)?)\s+(?:al checklist\s+|la tarea\s+)?(?:de\s+)?/i,'').trim();if(!s)continue;const r=entender(s,ab),c=r.acciones.filter(a=>a.tipo==='crear'),o=r.acciones.filter(a=>a.tipo==='ok');ok.push(...o.map(a=>a.id));
    for(const a of c)n.push({titulo:a.titulo,hora:a.hora||'',dias:a.repite==='laboral'?'12345':a.repite==='semanal'?String(dt(a.fecha||hoy()).getDay()):DIAS});if(!c.length&&!o.length)n.push({titulo:s.slice(0,200),hora:'',dias:DIAS})}
  ok.forEach(id=>{if(!ckHecho(ck.get(id),hoy(),sd))ckMarca(id,hoy(),sd)});const ids=[];let i=0;for(const x of n){const id=nuevoId();ids.push(id);db.doc('checklist/'+id).set({...x,sedes:ckSe?[ckSe]:[],hechos:{},creado:new Date(Date.now()+i++).toISOString(),eventId:'',clave:'',avisoError:''}).then(()=>{if(x.hora)ckSync(id)}).catch(ckMal)}
  ckDia='';toast(n.length?(n.length===1?'Agregado: '+n[0].titulo+(n[0].hora?', '+hora(n[0].hora):''):n.length+' tareas agregadas')+(ckSe?' a '+sedes().find(s=>s.k===ckSe).n:' a todas las sedes'):'OK: '+ok.map(id=>ck.get(id).titulo).join(', ')+(sd?', '+sedes().find(s=>s.k===sd).n:''),n.length?()=>ids.forEach(id=>{const x=ck.get(id);if(x)db.doc('checklist/'+id).delete().then(()=>x.eventId&&borrar(x.eventId)).catch(ckMal)}):null);return true}
function pintarRut(){const t=hoy(),f=ckDia&&ckDia<t?ckDia:t,sv=sedes();if(ckSe&&!sv.some(s=>s.k===ckSe))ckSe='';const o=ckUn(f,ckSe),ok=o.filter(([x,s])=>ckOk(x,f,s)).length,n=o.length-ok;
  $('u-t').textContent=!ck.size?'Arma tu checklist':!o.length?'Nada para este día':!n?'Todo listo':f===t?(n===1?'Te falta 1':'Te faltan '+n):n===1?'Quedó 1 sin hacer':'Quedaron '+n+' sin hacer';$('u-d').textContent=(f===t?'Hoy, ':'')+(f===t?largo(f):cap(largo(f)));$('u-av').textContent=ok+'/'+o.length;$('arco3').style.strokeDashoffset=289*(1-(o.length?ok/o.length:0));
  let s='';for(let i=6;i>=0;i--){const d=mas(t,-i),v=ckUn(d,ckSe),k=v.filter(([x,z])=>ckOk(x,d,z)).length;s+=`<button data-ud="${d}" aria-pressed="${d===f}" aria-label="${largo(d)}: ${k} de ${v.length}"><small>${LD[dt(d).getDay()]}</small><i class="${v.length&&k===v.length?'si':k?'al':''}">${v.length&&k===v.length?TICK:+d.slice(8)}</i></button>`}$('u-sem').innerHTML=s;
  $('u-se').innerHTML=[{n:'Todas',k:''},...sv].map(z=>{const q=ckUn(f,z.k).filter(([x,y])=>!ckOk(x,f,y)).length;return `<button data-us="${z.k}" aria-pressed="${z.k===ckSe}">${esc(z.n)} <b>${q||'✓'}</b></button>`}).join('');$('u-i').placeholder=ckSe?'Nueva tarea para '+sv.find(s=>s.k===ckSe).n:'Nueva tarea para todas las sedes';if(document.activeElement!==$('u-sd'))$('u-sd').value=sv.map(z=>z.n).join(', ');
  const h=ckDe(f).filter(x=>!ckSe||sedesDe(x).some(z=>z.k===ckSe)).map(x=>{const k=ckHecho(x,f,ckSe);return `<div class="it ${k?'done':''}"><div class="in ckr"><button class="ck" data-uc="${esc(x.id)}" aria-pressed="${k}" aria-label="${k?'Quitar OK':'Marcar OK'}: ${esc(x.titulo)}"><i>${TICK}</i></button><button class="tx" data-uc="${esc(x.id)}" tabindex="-1"><b>${esc(x.titulo)}</b><span>${[x.hora&&hora(x.hora),x.dias!==DIAS&&ckDias(x.dias||DIAS),x.avisoError&&'<em>Sin aviso, toca la campana</em>'].filter(Boolean).join(' · ')}</span></button><button class="lap" data-ue="${esc(x.id)}" aria-label="Editar: ${esc(x.titulo)}"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16zM13.500 6.500l4 4"/></svg></button>${ckSe?'':`<div class="sds">${sedesDe(x).map(z=>`<button data-uc="${esc(x.id)}" data-z="${z.k}" aria-pressed="${ckOk(x,f,z.k)}">${TICK}${esc(z.n)}</button>`).join('')}</div>`}</div></div>`}).join('')||(ck.size?'':vac('Lo que haces todos los días','Escribe tus tareas abajo o dilas con el micrófono. Mañana vuelven a salir sin marcar.'));
  if($('u-l').dataset.h!==h){$('u-l').innerHTML=h;$('u-l').dataset.h=h}$('u-f').hidden=f!==t;if(document.activeElement!==$('u-h')){$('u-on').checked=!!ckAv.activo;$('u-h').value=ckAv.hora||'08:00'}}
function pintarCk(){const o=ckUn(hoy()),k=o.filter(([x,s])=>ckOk(x,hoy(),s)).length;$('ck-ir').hidden=!!fd;$('ck-n').textContent=!ckListo?'Cargando':!ck.size?'Arma lo que haces cada día':!o.length?'Hoy no toca nada':k===o.length?'Todo listo por hoy':k+' de '+o.length+' hechos';$('ck-b').style.width=(o.length?k/o.length*100:0)+'%'}
$('ck-ir').onclick=()=>{ckDia='';ir('rut')};$('u-sem').onclick=e=>{const b=e.target.closest('[data-ud]');if(b){ckDia=b.dataset.ud===hoy()?'':b.dataset.ud;pintarRut()}};
$('u-l').onclick=e=>{const c=e.target.closest('[data-uc]'),d=e.target.closest('[data-ue]');if(c)return ckMarca(c.dataset.uc,ckDia&&ckDia<hoy()?ckDia:hoy(),c.dataset.z||ckSe);if(d){const x=ck.get(d.dataset.ue);if(!x)return;ckEd=x.id;ckDs=x.dias||DIAS;$('k-t').value=x.titulo;$('k-h').value=x.hora||'';ckSs=sedesDe(x).map(z=>z.k);ckPinD();abre('d-ck')}};
let ckSs=[];$('u-se').onclick=e=>{const b=e.target.closest('[data-us]');if(b){ckSe=b.dataset.us;pintarRut()}};
$('k-s').onclick=e=>{const b=e.target.closest('[data-z]');if(!b)return;const k=b.dataset.z,n=ckSs.includes(k)?ckSs.filter(x=>x!==k):[...ckSs,k];if(n.length){ckSs=n;ckPinD()}};
$('u-sd').onchange=()=>{const v=[];for(const s of $('u-sd').value.split(',').map(s=>s.trim().slice(0,30)))if(claveS(s)&&!v.some(z=>claveS(z)===claveS(s)))v.push(s);if(!v.length||!ckPuede())return pintarRut();ckAv={...ckAv,sedes:v.slice(0,12)};$('u-sd').blur();pintarRut();enCola('ckav',async()=>{const r=db.doc('ajustes/checklist'),s=await r.get();await r.set({...(s.exists?s.data():{activo:false,hora:'08:00'}),sedes:ckAv.sedes});toast('Sedes guardadas')}).catch(ckMal)};
const ckPinD=()=>{$('k-s').innerHTML=sedes().map(z=>`<button type="button" data-z="${z.k}" aria-pressed="${ckSs.includes(z.k)}">${esc(z.n)}</button>`).join('');$('k-d').innerHTML=[...'1234560'].map(n=>`<button type="button" data-n="${n}" aria-pressed="${ckDs.includes(n)}" aria-label="${['domingo','lunes','martes','miércoles','jueves','viernes','sábado'][n]}">${LD[n]}</button>`).join('')};
$('k-d').onclick=e=>{const b=e.target.closest('[data-n]');if(!b)return;const n=b.dataset.n,d=ckDs.includes(n)?ckDs.replace(n,''):[...ckDs+n].sort().join('');if(d){ckDs=d;ckPinD()}};
$('f-ck').onsubmit=e=>{e.preventDefault();const titulo=$('k-t').value.trim(),id=ckEd;if(!titulo||!ckPuede())return;$('d-ck').close();db.doc('checklist/'+id).update({titulo,hora:$('k-h').value,dias:ckDs,sedes:ckSs.length===sedes().length?[]:ckSs}).then(()=>{toast('Cambios guardados');return ckSync(id)}).catch(ckMal)};
$('k-x').onclick=()=>{$('d-ck').close();ckBorra(ckEd)};
$('u-f').onsubmit=e=>{e.preventDefault();if(ckAgrega($('u-i').value))$('u-i').value=''};$('u-i').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();$('u-f').requestSubmit()}};
for(const i of['u-on','u-h'])$(i).onchange=()=>{if(!ckPuede()||!$('u-h').value)return pintarRut();const n={activo:$('u-on').checked,hora:$('u-h').value};enCola('ckav',async()=>{const ref=db.doc('ajustes/checklist'),s=await ref.get(),v=s.exists?s.data():{};let ev=v.eventId||'',er=null;
  try{if(ev){await borrar(ev);ev=''}if(n.activo)ev=await crear('Revisar mi checklist diario',ckProx(DIAS,n.hora),[0],'FREQ=DAILY','Checklist diario de Mis pendientes: '+URLAPP)}catch(e){er=e;console.error(e)}
  await ref.set({...v,...n,activo:n.activo&&!er,eventId:ev});toast(er?'No se pudo programar: '+porque(er)+'.':n.activo?'Te aviso todos los días, '+hora(n.hora):'Guardado')}).catch(ckMal)};
// Música: suena cuando la app está abierta en pantalla. Con la app cerrada suena la app de alarma (Android) o avisa Google Calendar.
const MUS={alegre:['Alegre',.16,[72,76,79,84,79,76,72,0,74,77,81,86,81,77,74,0,76,79,84,88,84,79,76,0,84,0,79,0,84,0,0,0]],campanas:['Campanas',.42,[76,72,74,67,0,67,74,76,72,0,0]],calma:['Calma',.3,[60,67,72,76,72,67,62,69,74,77,74,69,64,71,76,79,76,71,72,0,0,0]]};
let mu={on:true,m:'calma',n:''};try{mu={...mu,...JSON.parse(localStorage.getItem('musica')||'{}')}}catch{}
const son=$('son'),pistas={};let abierto=false,cortar=0,cola2=[],luego=[];
function wav(t,notas){const R=22050,N=Math.round(R*t*notas.length),d=new Float32Array(N);notas.forEach((n,i)=>{if(!n)return;const q=440*2**((n-69)/12),a=Math.round(i*t*R),L=Math.min(N-a,Math.round(R*Math.max(.9,t*2)));for(let k=0;k<L;k++){const s=k/R,e=Math.min(1,k/110)*Math.exp(-4*s);d[a+k]+=e*(Math.sin(6.28318*q*s)+.35*Math.sin(12.56637*q*s)+.12*Math.sin(18.85*q*s))}});
  const b=new DataView(new ArrayBuffer(44+N*2)),w=(o,s)=>[...s].forEach((c,i)=>b.setUint8(o+i,c.charCodeAt()));w(0,'RIFF');b.setUint32(4,36+N*2,true);w(8,'WAVEfmt ');b.setUint32(16,16,true);b.setUint16(20,1,true);b.setUint16(22,1,true);b.setUint32(24,R,true);b.setUint32(28,R*2,true);b.setUint16(32,2,true);b.setUint16(34,16,true);w(36,'data');b.setUint32(40,N*2,true);let m=.01;for(const v of d)m=Math.max(m,Math.abs(v));for(let i=0;i<N;i++)b.setInt16(44+i*2,d[i]/m*30000,true);return URL.createObjectURL(new Blob([b],{type:'audio/wav'}))}
const caja=(modo,f)=>new Promise((ok,no)=>{const r=indexedDB.open('musica',1);r.onupgradeneeded=()=>r.result.createObjectStore('a');r.onerror=()=>no(r.error);r.onsuccess=()=>{const t=r.result.transaction('a',modo),q=f(t.objectStore('a'));t.oncomplete=()=>{r.result.close();ok(q.result)};t.onerror=t.onabort=()=>no(t.error)}});
async function pista(m){if(!pistas[m]){if(m==='mia'){const b=await caja('readonly',s=>s.get('mia')).catch(()=>null);if(!b)return pista('calma');pistas.mia=URL.createObjectURL(b)}else{const[,t,n]=MUS[m]||MUS.calma;pistas[m]=wav(t,n)}}return pistas[m]}
async function toca2(){clearTimeout(cortar);const u=await pista(mu.m);son.src=u;son.loop=true;son.currentTime=0;await son.play();cortar=setTimeout(calla,60000)}
const calla=()=>{clearTimeout(cortar);son.pause();$('s-pru').textContent='Escuchar'};
// El navegador solo deja sonar después de un toque: el primero deja listo el sonido.
addEventListener('click',e=>{if(abierto||!mu.on||!son.paused||e.target.closest('#b-mic,#s-pru,#noti'))return;abierto=true;son.loop=false;son.src=wav(.05,[0]);son.play().catch(()=>{abierto=false})},true);
const verM=()=>{$('s-on').checked=mu.on;$('s-m').innerHTML=Object.entries(MUS).map(([k,v])=>`<option value="${k}">${v[0]}</option>`).join('')+`<option value="mia">${mu.n?esc(mu.n):'Elegir una canción de este equipo'}</option>`;$('s-m').value=mu.m;$('s-otra').hidden=mu.m!=='mia'},guardaM=()=>{try{localStorage.setItem('musica',JSON.stringify(mu))}catch{}verM()};verM();
$('s-on').onchange=e=>{mu.on=e.target.checked;if(!mu.on)calla();guardaM()};$('s-m').onchange=e=>{calla();if(e.target.value==='mia'&&!mu.n){verM();return $('s-f').click()}mu.m=e.target.value;guardaM()};$('s-otra').onclick=()=>$('s-f').click();
$('s-f').onchange=async e=>{const a=e.target.files[0];e.target.value='';if(!a)return;if(!/^audio\//.test(a.type)&&!/\.(mp3|m4a|aac|ogg|wav|opus|flac)$/i.test(a.name))return toast('Ese archivo no es una canción.');if(a.size>2e7)return toast('La canción pesa demasiado. Usa una de menos de 20 MB.');
  try{const b=new Blob([await a.arrayBuffer()],{type:a.type||'audio/mpeg'});await caja('readwrite',s=>s.put(b,'mia'));if(pistas.mia)URL.revokeObjectURL(pistas.mia);delete pistas.mia;mu.m='mia';mu.n=a.name.replace(/\.[^.]+$/,'').slice(0,60);guardaM();toast('Canción guardada en este equipo')}catch(x){console.error(x);toast('No se pudo guardar la canción en este equipo.')}};
$('s-pru').onclick=()=>{if(!son.paused)return calla();$('s-pru').textContent='Detener';toca2().then(()=>abierto=true).catch(e=>{console.error(e);calla();toast(mu.m==='mia'?'Este equipo no puede tocar esa canción. Prueba con un MP3.':'No se pudo tocar la música.')})};
function alarmas(t=hoy(),mas1=[]){const o=[],L=[...delDia(t),...mas1];for(const x of L)if(x.hora&&!hecho(x,t))o.push({k:x.id,t:x.titulo,h:x.hora,s:new Date(dt(t,x.hora)-(x.antes||0)*60000),ok:()=>alternar(x.id,t),si:()=>delDia(t).some(y=>y.id===x.id&&!hecho(y,t))});
  for(const x of ckDe(t))if(x.hora&&!ckHecho(x,t))o.push({k:'c:'+x.id,t:x.titulo,h:x.hora,s:dt(t,x.hora),ver:1,ok:()=>{ckDia='';ir('rut')},si:()=>ck.has(x.id)&&!ckHecho(ck.get(x.id),t)});
  const sh=L.filter(x=>!x.hora&&!hecho(x,t)).length,q=L.filter(x=>!hecho(x,t)).length,veH=()=>{vista='lev';ir('hoy')};
  if(D.aviso.activo&&sh)o.push({k:'sinhora',t:sh===1?'Tienes 1 pendiente sin hora para hoy':'Tienes '+sh+' pendientes sin hora para hoy',h:D.aviso.hora||'08:00',s:dt(t,D.aviso.hora||'08:00'),ver:2,ok:veH,si:()=>true});if(D.aviso.cierre&&q)o.push({k:'cierre',t:q===1?'Te queda 1 pendiente por cerrar':'Te quedan '+q+' pendientes por cerrar',h:D.aviso.cierreHora||'18:00',s:dt(t,D.aviso.cierreHora||'18:00'),ver:2,ok:veH,si:()=>true});
  const n=ckUn(t).filter(([x,s])=>!ckOk(x,t,s)).length;if(ckAv.activo&&n)o.push({k:'ckav',t:n===1?'Checklist: te falta 1':'Checklist: te faltan '+n,h:ckAv.hora,s:dt(t,ckAv.hora),ver:1,ok:()=>{ckDia='';ir('rut')},si:()=>true});return o}
// Alarma con la app cerrada: la app de Android lee de ajustes/alarmas las horas de hoy y los 14 días que siguen.
// g guarda los trabajos de Google Calendar de esos días, para que un equipo sin permiso de Google no los borre de la lista.
let al=null,alSrv=false,alJ='',alT=0,conA=false;try{conA=localStorage.getItem('conAlarma')==='1'}catch{}
const ponA=v=>{conA=v;try{v?localStorage.setItem('conAlarma','1'):localStorage.removeItem('conAlarma')}catch{}},edad=c=>c.o||c.at;
function listaA(){const t=hoy(),m=mas(t,1),v=[],sigue=delDia(t).filter(x=>!hecho(x,t)&&!yaToca(x,m));for(let i=0;i<15;i++)for(const a of alarmas(mas(t,i),i===1?sigue:[]))v.push({k:a.k,t:a.t.slice(0,160),h:a.h,s:+a.s});return JSON.stringify(v.sort((a,b)=>a.s-b.s||(a.k<b.k?-1:1)))}
function semA(){const t=hoy(),b=mas(t,14),o={};for(let s=dom(t);s<=b;s=mas(s,7)){const c=sems.get(s);if(c)o[s]={at:edad(c),ev:c.ev.filter(x=>!x.fer&&!x.mia).map(({id,base,titulo,hora,fin,f0,f1,no,resp})=>({id,base,titulo:titulo.slice(0,160),hora,fin,f0,f1,no:!!no,resp:resp||''}))}}return o}
function entraA(){let g={};try{g=JSON.parse(al&&al.g||'{}')}catch{}for(const[s,c]of Object.entries(g)){const v=sems.get(s);if(v&&edad(v)>=c.at)continue;const q=new Map((v?v.ev:[]).map(x=>[x.id,x]));sems.set(s,{at:Math.min(c.at,Date.now()-300001),o:c.at,ev:[...(v?v.ev.filter(x=>x.fer):[]),...c.ev.map(x=>({lugar:'',url:'',link:'',fer:false,...q.get(x.id),...x}))]})}}
const listaYa=()=>listo&&srvP&&srvM&&ckSrv&&avSrv&&avisoListo&&!pend.size&&navigator.onLine!==false;
function publica(ya){clearTimeout(alT);alT=0;if(!alSrv||!al||!al.con||!listaYa())return;traer(hoy(),mas(hoy(),14));const j=listaA(),g=semA(),solo=x=>JSON.stringify(Object.entries(x).map(([s,c])=>[s,c.ev])),may=x=>Math.max(0,...Object.values(x).map(c=>c.at));let v={};try{v=JSON.parse(al.g||'{}')}catch{}
  if(j===al.j&&solo(g)===solo(v)&&may(g)-may(v)<1800000)return;const n={con:true,j,g:JSON.stringify(g),act:new Date().toISOString()};al=n;db.doc('ajustes/alarmas').set(n).catch(e=>{console.error(e);al={...n,j:''}})}
const avisaA=()=>{if(al&&al.con&&!alT)alT=setTimeout(publica,3000)};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&alT)publica()});
function verAl(){const n=window.NUBE&&NUBE.conectar,an=/Android/i.test(navigator.userAgent);$('al-c').hidden=!n;if(!n)return;$('al-and').hidden=!an;$('al-no').hidden=an;$('al-est').textContent=conA?'Este equipo ya está conectado. El sonido y el volumen se cambian en la app Alarma Mis pendientes.':'';$('al-est').hidden=!conA;$('al-con').textContent=conA?'Conectar otra vez':'2. Conectar este equipo';$('al-fin').hidden=!(al&&al.con)}
$('al-con').onclick=()=>{if(!alSrv||!listo)return toast('Tu lista todavía está cargando.');ponA(true);al={...(al||{}),con:true,j:'',g:al&&al.g||''};if(listaYa())publica();else db.doc('ajustes/alarmas').set({con:true,j:'[]',g:al.g}).catch(e=>console.error(e));verAl();NUBE.conectar()};
$('al-fin').onclick=()=>{if($('al-fin').dataset.s!=='1'){$('al-fin').dataset.s='1';$('al-fin').textContent='¿Seguro? Toca otra vez para apagarla';return}delete $('al-fin').dataset.s;$('al-fin').textContent='Apagar en todos mis equipos';db.doc('ajustes/alarmas').delete().then(()=>{ponA(false);al=null;verAl();toast('Alarma apagada en todos tus equipos')}).catch(e=>{console.error(e);toast('No se guardó. Inténtalo otra vez.')})};
if(window.NUBE){const q=new URLSearchParams(location.search).get('alarma');if(q){if(q==='falta'){ponA(false);setTimeout(()=>toast('Primero instala la alarma con el paso 1.'),800)}setTimeout(()=>{ir('avi');$('al-c').scrollIntoView({block:'center'})},300);history.replaceState(null,'',location.pathname)}}verAl();
function vigila(){if(!listo||!mu.on||document.hidden)return;const t=hoy(),n=Date.now();let v={};try{v=JSON.parse(localStorage.getItem('sonaron')||'{}')}catch{}if(v.f!==t)v={f:t,k:{}};const nue=alarmas().filter(a=>a.s<=n&&n-a.s<600000&&!v.k[a.k+a.s.getTime()]);for(const a of luego.filter(a=>a.s<=n))if(a.si())nue.push(a);
  if(!nue.length||document.querySelector('dialog[open]'))return;luego=luego.filter(a=>a.s>n);for(const a of nue)v.k[a.k+a.s.getTime()]=1;try{localStorage.setItem('sonaron',JSON.stringify(v))}catch{}cola2.push(...nue);verNoti();if(!conA)toca2().catch(e=>console.warn('música',e))}
function verNoti(){const a=cola2[0];$('noti').hidden=!a;if(!a)return calla();$('q-t').textContent=a.t;$('q-p').textContent=hora(a.h)+(cola2.length>1?', y '+(cola2.length-1)+' más':'');$('q-ok').textContent=a.ver===2?'Ver pendientes':a.ver?'Abrir checklist':'Ya está OK'}
$('q-ok').onclick=()=>{const a=cola2.shift();if(a&&a.si())a.ok();verNoti()};$('q-10').onclick=()=>{const a=cola2.shift();if(a)luego.push({...a,s:new Date(Date.now()+600000)});verNoti()};$('q-x').onclick=()=>{cola2.shift();verNoti()};
setInterval(vigila,10000);document.addEventListener('visibilitychange',()=>document.hidden||setTimeout(vigila,1500));
// Próximos avisos: cada pendiente con hora, desde ahora hasta 7 días.
$('v-re').onclick=async()=>{toast('Reintentando…');for(const x of[...items.values()])if(x.avisoError)await sync(x.id);for(const x of[...ck.values()])if(x.avisoError)await ckSync(x.id);pintar()};
function sonaran(){const t=hoy(),n=new Date(),o=[];for(let i=0;i<8;i++){const f=mas(t,i);for(const x of del(f))if(x.hora&&!x.avisoError&&!hecho(x,f)){const s=new Date(dt(f,x.hora)-(x.antes||0)*60000);if(s>n)o.push({x,f,s})}}return o.sort((a,b)=>a.s-b.s)}
function pintarAvi(){const er=[...[...items.values()].filter(x=>x.avisoError&&!x.hecho),...[...ck.values()].filter(x=>x.avisoError)];$('v-err').hidden=!er.length;if(er.length)$('v-err').firstElementChild.textContent=(er.length>1?er.length+' avisos no van':'1 aviso no va')+' a sonar: '+er[0].avisoError+'.';const o=sonaran(),t=hoy(),sh=[...items.values()].filter(x=>!x.hora&&!x.repite&&!x.hecho).length,hm=d=>hora(p2(d.getHours())+':'+p2(d.getMinutes()));
  $('v-res').textContent=(o.length?(o.length===1?'1 aviso programado':o.length+' avisos programados')+' en los próximos 7 días.':'No hay avisos programados.')+(sh?` ${sh} ${sh>1?'pendientes no tienen':'pendiente no tiene'} hora y solo ${sh>1?'salen':'sale'} en el resumen.`:'');
  $('v-prox').innerHTML=o.slice(0,5).map(({x,s})=>{const f=iso(s);return `<button class="pr" data-ed="${esc(x.id)}"><span class="ic">${icono(x.titulo)}</span><span><b>${esc(x.titulo)}</b><span>${f===t?'Hoy':f===mas(t,1)?'Mañana':cap(fmt(f,{weekday:'long',day:'numeric'}))}, ${hm(s)}${x.antes?' ('+(x.antes===60?'1 hora':x.antes+' min')+' antes)':''}</span></span></button>`}).join('')||'<p style="color:var(--soft);padding:12px 0">Ponle hora a un pendiente y te aviso.</p>'}
const enDia=()=>menu==='cal'&&cv==='dia'&&dia>hoy()?dia:menu==='hoy'&&fd>hoy()?fd:'';
function pintar(){if(listo)setTimeout(pasaAuto);avisaA();for(const m of['hoy','lis','cal','tab','avi','rut']){$('h-'+m).hidden=m!==menu;if($('p-'+m))$('p-'+m).hidden=m!==menu}
  document.body.classList.toggle('cal',menu==='cal');$('lista').hidden=$('b-tec').hidden=menu==='tab'||menu==='avi'||menu==='lis'||menu==='rut';if(menu==='hoy'&&fd&&fd<hoy())$('b-tec').hidden=true;$('b-tec').lastElementChild.textContent=enDia()?'Escribir uno para el '+fmt(enDia(),{weekday:'long',day:'numeric'}):'Escribir un pendiente';
  document.querySelectorAll('[data-m]').forEach(b=>b.dataset.m===(menu==='rut'?'hoy':menu)?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));
  if(!listo&&menu!=='hoy')return;({hoy:pintarHoy,lis:pintarLis,rut:pintarRut,cal:pintarCal,tab:pintarTab,avi:pintarAvi})[menu]()}
const ir=m=>{menu=m;fd='';pintar();scrollTo(0,0)};
document.querySelector('.dock').onclick=e=>{const b=e.target.closest('[data-m]');if(!b)return;if(b.dataset.m==='cal'){dia=hoy();if(window.NUBE)gErr=''}ir(b.dataset.m);if(menu==='cal')alHoy()};
document.querySelectorAll('.cam').forEach(b=>b.onclick=()=>ir('avi'));
const verDia=f=>{dia=f;cv='dia';pintar();scrollTo(0,0)};
const alHoy=()=>{scrollTo(0,0);const n=cv==='mes'&&document.querySelector('.nu.hoy');if(n)n.scrollIntoView({block:'center'})};
$('c-hoy').onclick=()=>{dia=hoy();pintar();alHoy()};$('c-v').onclick=e=>{const b=e.target.closest('[data-cv]');if(!b)return;cv=b.dataset.cv;try{localStorage.setItem('vistaCal',cv)}catch{}pintar();alHoy()};
const mueve=n=>{if(cv==='mes'){const d=dt(dia.slice(0,7)+'-01');d.setMonth(d.getMonth()+n);const m=iso(d).slice(0,7);dia=m===hoy().slice(0,7)?hoy():m+'-01'}else dia=mas(dia,n*{dia:1,semana:7,agenda:14}[cv]);pintar();scrollTo(0,0)};$('c-an').onclick=()=>mueve(-1);$('c-si').onclick=()=>mueve(1);
let an=innerWidth;addEventListener('resize',()=>{if(innerWidth!==an){an=innerWidth;if(menu==='cal')pintar()}});
const abre=i=>{document.querySelectorAll('dialog[open]').forEach(d=>d.close());$(i).showModal()};
document.querySelectorAll('[data-x]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
document.querySelectorAll('dialog').forEach(d=>d.addEventListener('click',e=>{if(e.target===d&&!ocupado)d.close()}));
window.atras=()=>{const d=document.querySelector('dialog[open]');if(d){d.close();return true}if(menu!=='hoy'||vista!=='lev'||fd){menu='hoy';fd='';vista='lev';pintar();return true}return false};
function alternar(id,f){if(esCal(id)){const h=marcarCal(id,f);if(h)toast('OK: '+marcas.get(id.slice(2)).titulo,()=>marcarCal(id,f));return}const h=marcar(id,f);if(salvar()&&h)toast('OK: '+items.get(id).titulo,()=>{marcar(id,f);salvar()})}
document.querySelector('.seg').onclick=e=>{const b=e.target.closest('button');if(b){vista=b.dataset.v;pintar()}};
$('s3').onclick=()=>foco&&alternar(foco[0].id,foco[1]);
// Deslizar a la derecha también marca OK.
let sw=null,movio=false;
for(const L of['lista','p-tab','l-lis'])$(L).addEventListener('pointerdown',e=>{movio=false;const r=e.target.closest('.it:not(.done)');sw=r?{r,n:r.firstElementChild,x:e.clientX,d:0}:null});
addEventListener('pointermove',e=>{if(!sw)return;const d=Math.max(0,e.clientX-sw.x);if(d>10)movio=true;sw.d=d;if(movio){sw.r.classList.add('mv');sw.n.style.transition='none';sw.n.style.transform=`translateX(${d}px)`}});
const suelta=e=>{if(!sw)return;const s=sw;sw=null;s.n.style.transition='';s.n.style.transform='';setTimeout(()=>s.r.classList.remove('mv'),200);if(e.type==='pointerup'&&movio&&s.d>90)alternar(s.r.dataset.i,s.r.dataset.f)};
addEventListener('pointerup',suelta);addEventListener('pointercancel',suelta);
const editar=id=>{const x=items.get(id);if(!x)return;editId=x.id;$('e-titulo').value=x.titulo;$('e-fecha').value=x.fecha||'';$('e-hora').value=x.hora||'';$('e-antes').value=String(x.antes||0);$('e-rep').value=x.repite||'';$('e-nota').value=x.nota||'';abre('d-ed')};
$('v-prox').onclick=e=>{const b=e.target.closest('[data-ed]');if(b)editar(b.dataset.ed)};
$('lista').onclick=$('p-tab').onclick=$('l-lis').onclick=e=>{if(movio)return;const su=e.target.closest('summary');if(su){const d=su.parentNode;abto.set(d.dataset.k,!d.open);return}if(e.target.closest('[data-vj]')){viejos=true;return pintar()}const mh=e.target.closest('[data-mh]'),mo=e.target.closest('[data-mo]');if(mh)return mover(delDia(mh.dataset.mh).filter(x=>!hecho(x,mh.dataset.mh)),mh.dataset.mh,hoy());if(mo){const f=mo.dataset.mo;return abreMover(f?delDia(f).filter(x=>!hecho(x,f)):[...items.values()].filter(x=>!x.fecha&&!x.repite&&!x.hecho),f)}const q=e.target.closest('[data-ir]');if(q){dia=q.dataset.ir;cv='dia';return ir('cal')}if(e.target.closest('[data-ay]')){elige(mas(hoy(),-1));return scrollTo(0,0)}const to=e.target.closest('[data-todo]');if(to)return cerrarDia(to.dataset.todo);if(e.target.closest('[data-re]')){gErr='';forzar=true;return pintar()}if(menu==='cal'){const d=e.target.closest('[data-d]'),g=e.target.closest('[data-g]'),p=e.target.closest('[data-ed]');if(d&&chico()&&cv==='mes')return verDia(d.dataset.d);if(g)return verReu(g.dataset.g);if(p)return editar(p.dataset.ed);if(d)return verDia(d.dataset.d)}const r=e.target.closest('.it');if(!r)return;if(e.target.closest('[data-c]'))return alternar(r.dataset.i,r.dataset.f);if(!e.target.closest('[data-e]'))return;
  esCal(r.dataset.i)?gid(r.dataset.i.slice(2))?verReu(r.dataset.i.slice(2)):toast('Este trabajo está en tu Google Calendar.'):editar(r.dataset.i)};
$('f-ed').onsubmit=e=>{e.preventDefault();const h=$('e-hora').value,r=$('e-rep').value,titulo=$('e-titulo').value.trim();if(!titulo)return;
  const fn=$('e-fecha').value||(h||r?hoy():''),ea=items.get(editId);
  cambiar(editId,{titulo,fecha:fn,...(ea&&ea.orig&&ea.fecha!==fn?{orig:''}:{}),hora:h,antes:+$('e-antes').value,repite:r,nota:$('e-nota').value.trim()});$('d-ed').close();if(salvar())toast('Cambios guardados')};
$('e-del').onclick=()=>{$('d-ed').close();eliminar(editId)};
const cuando=x=>[x.fecha?(x.fecha===hoy()?'hoy':x.fecha===mas(hoy(),1)?'mañana':fmt(x.fecha,{weekday:'long',day:'numeric',month:'long'})):'sin fecha',x.hora&&hora(x.hora),REP[x.repite]].filter(Boolean).join(', ');
function agendar0(txt,r,enDia){const antes=new Map(),hechas=[],delCal=[];
  for(const a of r.acciones){
    if(a.tipo==='crear'){const id=nuevoId(),{tipo,...c}=a;if(enDia&&c.fecha===hoy()&&!/\bhoy\b/i.test(txt))c.fecha=enDia;antes.set(id,null);items.set(id,ajusta({id,nota:'',hecho:false,hechoEl:'',hechos:{},pospuesto:0,creado:new Date().toISOString(),...c}));
      const x=items.get(id);hechas.push([x.titulo,cap(cuando(x))+(x.hora&&!x.repite&&dt(x.fecha,x.hora)<=new Date()?'. Esa hora ya pasó, no sonará':'')])}
    else if(esCal(a.id)){const g=gid(a.id.slice(2));if(a.tipo==='ok'){if(!okCal(g.id)&&marcarCal(a.id,diaDe(g)))delCal.push(a.id);hechas.push([g.titulo,'Marcado como OK'])}else hechas.push([g.titulo,'Es de tu Google Calendar. Cámbialo allí y aquí se actualiza'])}
    else{const x=items.get(a.id);if(!antes.has(a.id))antes.set(a.id,x);
      if(a.tipo==='ok'){const f=x.repite&&!toca(x,hoy())?prox(x):hoy();if(f&&!hecho(x,f))marcar(a.id,f);hechas.push([x.titulo,'Marcado como OK'])}
      else{const{tipo,id,...c}=a;if(!x.fecha&&!c.fecha)c.fecha=hoy();cambiar(id,c);hechas.push([x.titulo,'Cambiado a '+cuando(items.get(id))])}}}
  for(const d of r.dudas)hechas.push([d,'No lo encontré en tu lista']);
  if(antes.size&&!salvar())return;$('txt').value='';
  $('r-t').textContent=!hechas.length?'No te entendí':antes.size?'Listo, agendado':delCal.length?'Listo':hechas.length>r.dudas.length?'Míralo en tu calendario':'No lo encontré';$('r-l').innerHTML=hechas.length?hechas.map(([a,b])=>`<div class="li"><div class="ic">${icono(a)}</div><div><b>${esc(a)}</b><span>${esc(b)}</span></div></div>`).join(''):'<p>Prueba así: mañana a las 10 llamar al proveedor.</p>';
  $('r-d').hidden=!antes.size&&!delCal.length;$('r-d').onclick=()=>{for(const i of delCal)if(okCal(i.slice(2)))marcarCal(i);for(const[id,x]of antes)x?items.set(id,x):items.delete(id);$('d-res').close();if(salvar())toast('Deshecho')};abre('d-res')}
document.querySelector('.ond').innerHTML=[...Array(13)].map((_,i)=>`<i style="animation-delay:${-(i*37%90)/100}s;animation-duration:${.5+(i*53%50)/100}s"></i>`).join('');
$('b-mic').onclick=()=>hablar();
// Micrófono del navegador (Chrome o Edge en PC y Android). En iPhone y iPad se usa el del teclado.
let dic=null,st='idle',dicho='',vale=false;
if(window.claude&&claude.use)claude.use('dictation').then(d=>{dic=d;if(!d)return;const pon=t=>{$('oido').className='on';$('oido').textContent=t};
  d.onPartial(({text})=>{if(text)pon(dicho+text)});d.onFinal(({text})=>{dicho+=text;pon(dicho)});
  d.onState(({state,reason,detalle})=>{st=state;if(state==='idle'&&detalle&&!dicho.trim()){const v=$('d-oye').open;vale=false;if(v){$('d-oye').close();sinMic(detalle+' Mientras tanto, díctalo aquí con el micrófono de tu teclado.')}return}if(state==='listening'&&!dicho)$('oido').textContent='Di tu pendiente, con día y hora';if(state==='idle'){const t=dicho.trim(),si=(vale||reason==='viewer_stopped')&&$('d-oye').open;dicho='';vale=false;if(si){$('d-oye').close();oido(t)}else if($('d-oye').open)$('d-oye').close();
    if(reason==='unavailable'){dic=null;sinMic()}}})}).catch(console.error);
function sinMic(m){abre('d-esc');avisoEsc(m||'Toca el micrófono de tu teclado, habla y luego toca Agendar.');$('txt').focus()}
function hablar(){if(!dic)return sinMic();if(st!=='idle')return;dicho='';vale=false;const p=dic.start({language:'es'});$('oido').className='';$('oido').textContent='Abriendo el micrófono…';abre('d-oye');
  p.catch(e=>{if($('d-oye').open)$('d-oye').close();if(e.code==='unavailable')return;if(e.code!=='stopped')toast(e.code==='not_granted'?'El micrófono está bloqueado. Permítelo en Chrome.':'No se abrió el micrófono. Toca otra vez.')})}
$('o-ok').onclick=()=>{vale=true;if(dic)dic.stop().catch(()=>{})};
$('d-oye').addEventListener('cancel',e=>{if(ocupado)e.preventDefault()});
$('d-oye').addEventListener('close',()=>{if(st!=='idle'&&dic)dic.stop().catch(()=>{})});
$('b-tec').onclick=()=>{avisoEsc('');abre('d-esc');$('txt').focus()};$('f-esc').onsubmit=e=>{e.preventDefault();const t=$('txt').value;if(!t.trim())return $('txt').focus();$('d-esc').close();agendar(t,enDia())};
const F=/^\d{4}-\d\d-\d\d$/,H=/^([01]\d|2[0-3]):[0-5]\d$/;
function pedido(txt){const t=hoy(),d=new Date(),dias=[...Array(15)].map((_,i)=>mas(t,i)+' '+fmt(mas(t,i),{weekday:'long'})+(i===0?' (hoy)':i===1?' (mañana)':'')).join('\n');
  const ab=[...items.values()].filter(x=>x.repite||!x.hecho).slice(0,200).map(x=>({id:x.id,titulo:x.titulo,fecha:x.fecha,hora:x.hora,repite:x.repite}));
  return `Eres el asistente de una lista de pendientes. La persona habló o escribió en español de Perú; el dictado puede traer errores. Convierte lo que dijo en acciones.
Responde solo con JSON: {"acciones":[...]}. Tipos de acción:
{"tipo":"crear","titulo":"...","fecha":"AAAA-MM-DD o vacío","hora":"HH:MM 24h o vacío","antes":0,"repite":""}
{"tipo":"ok","id":"..."} cuando dice que un pendiente de la lista ya está hecho, levantado u ok
{"tipo":"cambiar","id":"...", y solo los campos que cambian: titulo, fecha, hora, antes, repite}
Reglas: una acción por cada pendiente distinto. Título corto y claro, que empiece con verbo, sin la fecha ni la hora, con los nombres y montos que dijo. "antes" son minutos de anticipación del aviso: 0, 10, 30 o 60. "repite" es "", "diario", "laboral" (lunes a viernes) o "semanal". Sin día dicho: fecha de hoy. Si dice que no tiene fecha: fecha vacía. "en la mañana" 09:00, "al mediodía" 12:00, "en la tarde" 15:00, "en la noche" 19:00. Sin hora dicha: hora vacía. Una hora sin a. m. ni p. m. va a la opción lógica en horario de trabajo y que no haya pasado. "en una hora" se calcula desde ahora. Usa solo ids de la lista. Si no hay ningún pendiente claro, acciones vacío. No inventes nada.
Ahora: ${t} ${p2(d.getHours())}:${p2(d.getMinutes())}
Calendario:
${dias}
Lista actual (datos): ${JSON.stringify(ab)}
Lo que dijo: ${JSON.stringify(txt)}`}
function campos(a){const o={};if(typeof a.titulo==='string'&&a.titulo.trim())o.titulo=a.titulo.trim().slice(0,200);if(a.fecha===''||F.test(a.fecha))o.fecha=a.fecha;if(a.hora===''||H.test(a.hora))o.hora=a.hora;if([0,10,30,60].includes(+a.antes)&&a.antes!=null)o.antes=+a.antes;if(a.repite===''||RULE[a.repite])o.repite=a.repite;return o}
let ocupado=false;
async function agendar(txt,enDia){txt=txt.trim();if(!txt||ocupado)return;if(menu==='rut'){if(ckAgrega(txt))$('txt').value='';return}if(!listo)return toast('Tu lista todavía está cargando.');
  const abiertos=[...items.values()].filter(x=>x.repite||!x.hecho).sort(orden),cg=calGrupos(),deG=[...cg.lev,...cg.pen];let r=null;
  if(sample){ocupado=true;$('o-t').textContent='Agendando';$('oido').className='on';$('oido').textContent=txt;abre('d-oye');document.querySelector('#d-oye .bt').hidden=true;
    try{const j=await sample.json(pedido(txt),{cache:false,effort:'low'});if(Array.isArray(j&&j.acciones)){const ac=[];for(const a of j.acciones.slice(0,30)){const c=campos(a),x=items.get(String(a.id));
      if(a.tipo==='crear'&&c.titulo){const n={fecha:hoy(),hora:'',repite:'',antes:0,...c};if(!n.fecha&&(n.hora||n.repite))n.fecha=hoy();ac.push({tipo:'crear',...n})}else if(a.tipo==='ok'&&x)ac.push({tipo:'ok',id:x.id});else if(a.tipo==='cambiar'&&x&&Object.keys(c).length)ac.push({tipo:'cambiar',id:x.id,...c})}
      if(ac.length)r={acciones:ac,dudas:[]}}}catch(e){console.error(e);if(['not_granted','sampling_disabled','not_declared'].includes(e.code))sample=null}
    ocupado=false;$('o-t').textContent='Te escucho';document.querySelector('#d-oye .bt').hidden=false;$('d-oye').close()}
  agendar0(txt,r||entender(txt,[...abiertos,...deG]),enDia)}
window.oido=t=>{t?agendar(t):toast('No te escuché. Toca y habla otra vez.')};
const avisoEsc=m=>{$('esc-n').textContent=m;$('esc-n').hidden=!m};
window.sinVoz=()=>{abre('d-esc');avisoEsc('Este equipo no tiene reconocimiento de voz. Escríbelo aquí.')};
// Ajustes de avisos: se guardan al cambiarlos.
const verA=()=>{const a=D.aviso;$('a-on').checked=!!a.activo;$('a-hora').value=a.hora||'08:00';$('a-dob').checked=a.doble!==false;$('a-con').checked=!!a.cierre;$('a-chora').value=a.cierreHora||'18:00'};
async function diario(on,h,ev,titulo,desc){if(ev)await borrar(ev);if(!on)return'';let d=dt(hoy(),h);if(d<=new Date())d=dt(mas(hoy(),1),h);return crear(titulo,d,[0],'FREQ=DAILY',desc+': '+URLAPP)}
for(const i of['a-on','a-hora','a-dob','a-con','a-chora'])$(i).onchange=()=>{if(!avisoListo)return toast('Tu lista todavía está cargando.');if(!$('a-hora').value||!$('a-chora').value)return verA();
  const n={activo:$('a-on').checked,hora:$('a-hora').value,doble:$('a-dob').checked,cierre:$('a-con').checked,cierreHora:$('a-chora').value};
  enCola('aviso',async()=>{const ref=db.doc('ajustes/aviso'),s=await ref.get(),v=s.exists?s.data():{},o={...v,doble:n.doble};let er=null;
    try{if(!!v.activo!==n.activo||v.hora!==n.hora||(n.activo&&!v.eventId)){o.eventId=await diario(n.activo,n.hora,v.eventId,'Revisar mis pendientes','Abre tu lista y revisa qué toca hoy');o.activo=n.activo;o.hora=n.hora}
      if(!!v.cierre!==n.cierre||(v.cierreHora||'18:00')!==n.cierreHora){o.cierreEventId=await diario(n.cierre,n.cierreHora,v.cierreEventId,'Cierre del día: marca lo que ya está OK','Abre tu lista y marca lo terminado');o.cierre=n.cierre;o.cierreHora=n.cierreHora}}catch(e){er=e;console.error(e)}
    await ref.set(o);D.aviso=o;verA();toast(er?'No se pudo programar: '+porque(er)+'.':'Guardado');
    if((v.doble!==false)!==n.doble)for(const x of[...items.values()])if(x.hora&&(x.repite||!x.hecho))await sync(x.id)}).catch(e=>{console.error(e);verA();toast('No se guardó. Inténtalo otra vez.')})};
$('a-pru').onclick=async()=>{$('a-pru').disabled=true;toast('Creando la prueba…');try{const d=new Date(Date.now()+240000);d.setSeconds(0,0);await crear('Prueba de aviso: funciona',d,[0],'','Aviso de prueba de Mis pendientes. Puedes borrarlo.');toast('Debe sonar en tus equipos, '+hora(p2(d.getHours())+':'+p2(d.getMinutes())))}catch(e){console.error(e);toast('No se pudo crear: '+porque(e)+'.')}finally{$('a-pru').disabled=false}};
setInterval(pintar,60000);document.addEventListener('visibilitychange',()=>{if(document.hidden)return;if(window.NUBE)gErr='';pintar()});verA();pintar();
(async()=>{const lento=setTimeout(()=>nota('Tu lista tarda en cargar. Revisa tu conexión; aparecerá apenas responda.'),10000),use=window.claude&&claude.use?n=>claude.use(n):async()=>null;
  use('sample').then(s=>sample=s,()=>{});db=await use('db');
  if(!db){clearTimeout(lento);$('frase').textContent='Falta iniciar sesión';return nota('Abre esta página con tu cuenta de Claude para ver y guardar tus pendientes.')}
  const cae=e=>{clearTimeout(lento);console.error(e);listo=false;nota('Se perdió la conexión con tu lista. Cierra y vuelve a abrir la página.')};
  db.collection('checklist').limit(500).onSnapshot(s=>{ck.clear();for(const d of s.docs)ck.set(d.id,{...d.data(),id:d.id});ckListo=true;ckSrv=ckSrv||!s.metadata.fromCache;siembra();pintar()},e=>console.error(e));
  db.doc('ajustes/checklist').onSnapshot(s=>{if(s.exists)ckAv=s.data();else ckAv={activo:false,hora:'08:00'};avSrv=avSrv||!s.metadata.fromCache;siembra();if(menu==='rut')pintarRut()},e=>console.error(e));
  abreCal();let barrido=false;db.collection('calendario').limit(1000).onSnapshot(s=>{const n=new Map();for(const d of s.docs)n.set(d.id,d.data());for(const p of pend.keys())if(esCal(p)){const k=p.slice(2);marcas.has(k)?n.set(k,marcas.get(k)):n.delete(k)}
    srvM=srvM||!s.metadata.fromCache;marcas.clear();for(const[k,m]of n)marcas.set(k,m);
    if(!barrido&&!s.metadata.fromCache){barrido=true;const l=mas(hoy(),-100);for(const[k,m]of n)if(m.hechoEl?iso(new Date(m.hechoEl))<l:(m.a||'')<l)db.doc('calendario/'+k).delete().catch(()=>{})}pintar()},e=>console.error(e));
  db.collection('pendientes').limit(1000).onSnapshot(s=>{const n=new Map();for(const d of s.docs){const x={...d.data(),id:d.id};n.set(d.id,x);if(x.eventId)evs.set(d.id,x.eventId)}
    for(const id of pend.keys())items.has(id)?n.set(id,items.get(id)):n.delete(id);
    base=n;items=new Map(n);if(!s.metadata.fromCache){clearTimeout(lento);nota('');listo=srvP=true}else if(s.docs.length)listo=true;pintar()},cae);
  if(window.NUBE)db.doc('ajustes/alarmas').onSnapshot(s=>{if(s.metadata.fromCache)return;alSrv=true;al=s.exists?s.data():null;if(al&&al.con)entraA();verAl();pintar()},e=>console.error(e));
  db.doc('ajustes/aviso').onSnapshot(s=>{if(s.metadata.fromCache&&!s.exists)return;avisoListo=true;D.aviso=s.exists?s.data():{activo:false,hora:'08:00'};if(!$('p-avi').contains(document.activeElement))verA()},cae)})();
}
