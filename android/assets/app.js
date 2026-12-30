'use strict';{
const $=i=>document.getElementById(i);
const p2=n=>String(n).padStart(2,'0'),iso=d=>d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate());
const dt=(f,h='12:00')=>{const[a,b,c]=f.split('-').map(Number),[x,y]=h.split(':').map(Number);return new Date(a,b-1,c,x,y)};
const hoy=()=>iso(new Date()),mas=(f,n)=>{const d=dt(f);d.setDate(d.getDate()+n);return iso(d)};
const fmt=(f,o)=>new Intl.DateTimeFormat('es',o).format(dt(f));
const hora=h=>new Intl.DateTimeFormat('es-PE',{hour:'numeric',minute:'2-digit',hour12:true}).format(dt('2026-01-01',h));
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const REP={diario:'todos los días',laboral:'lunes a viernes',semanal:'cada semana'};
let D={items:[],aviso:{activo:true,hora:'08:00'}},items=new Map(),listo=false,editId=null,vista='lista',viejos=false,tt;
const A=window.App;
function cargar(){let s='';try{s=A.leer()}catch(e){nota('No pude abrir tu lista. Cierra la app y vuelve a abrirla.');return}
  if(s){try{const d=JSON.parse(s);D={...d,items:d.items||[],aviso:d.aviso||{activo:true,hora:'08:00'}}}catch(e){nota('Tu lista guardada está dañada. No la voy a sobrescribir.');return}}
  items=new Map(D.items.map(x=>[x.id,x]));listo=true;nota(A.permitido()?'':'Las notificaciones están apagadas: no te puedo avisar. Actívalas en la pestaña Avisos.')}
function salvar(){D.items=[...items.values()];if(!listo||!A.guardar(JSON.stringify(D))){cargar();pintar();toast('No se guardó. Inténtalo otra vez.');return false}pintar();return true}
window.recargar=()=>{cargar();pintar()};
const toca=(x,f)=>{if(!x.repite)return x.fecha===f;if(f<x.fecha)return false;const d=dt(f).getDay();return x.repite==='diario'||(x.repite==='laboral'?d>0&&d<6:d===dt(x.fecha).getDay())};
const hecho=(x,f)=>x.repite?!!(x.hechos||{})[f]:!!x.hecho;
const sig=(x,desde)=>{for(let i=0,f=desde>x.fecha?desde:x.fecha;i<8;i++,f=mas(f,1))if(toca(x,f))return f};

function toast(m,undo){const t=$('toast'),b=t.lastElementChild;t.firstElementChild.textContent=m;b.hidden=!undo;b.onclick=()=>{t.hidden=true;undo&&undo()};t.hidden=false;clearTimeout(tt);tt=setTimeout(()=>t.hidden=true,undo?8000:5000)}
function nota(m){$('nota').textContent=m||'';$('nota').hidden=!m}
const nuevoId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
// Si el momento de "antes" ya pasó pero la hora no, avisa a la hora.
function ajusta(x){if(x.fecha&&x.hora&&!x.repite&&x.antes){const s=dt(x.fecha,x.hora),n=new Date();if(s>n&&s-x.antes*60000<=n)x.antes=0}return x}
const cambiar=(id,d)=>{const x=items.get(id);if(!x)return;const n={...x,...d};if(['fecha','hora','repite','antes'].some(k=>k in d&&d[k]!==x[k]))n.pospuesto=0;items.set(id,ajusta(n))};
function marcar(id,f){const x=items.get(id);if(!x)return;const h=!hecho(x,f),ya=h?new Date().toISOString():'';
  cambiar(id,x.repite?{hechos:{...x.hechos,[f]:h?ya:false},pospuesto:0}:{hecho:h,hechoEl:ya,pospuesto:0});return h}
function eliminar(id){const x=items.get(id);if(!x)return;items.delete(id);if(salvar())toast('Eliminado: '+x.titulo,()=>{items.set(id,x);salvar()})}
function fila(x,f){const h=hecho(x,f),t=hoy(),m=[];
  if(!x.repite&&x.fecha&&x.fecha<t&&!h)m.push('<span class="bad">Era para el '+fmt(x.fecha,{day:'numeric',month:'short'})+'</span>');
  if(x.hora)m.push(esc(hora(x.hora)));if(x.repite)m.push(REP[x.repite]||'');
  if(h&&!x.repite&&x.hechoEl)m.push('hecho el '+fmt(iso(new Date(x.hechoEl)),{day:'numeric',month:'short'}));
  if(x.avisoError&&!h)m.push('<span class="bad">Sin aviso: '+esc(x.avisoError)+'</span>');if(x.nota)m.push(esc(x.nota.length>90?x.nota.slice(0,90)+'…':x.nota));
  if(!h&&f>t)m.unshift(f===mas(t,1)?'Mañana':fmt(f,{weekday:'short',day:'numeric',month:'short'}));if(!x.fecha&&!h)m.unshift('Sin fecha');
  return `<li class="${h?'d':''}"><button class="t" id="t-${esc(x.id)}-${f}" data-e="${esc(x.id)}"><b>${esc(x.titulo)}</b>${m.length?'<small>'+m.join(' · ')+'</small>':''}</button><button class="c" aria-pressed="${h}" aria-label="${h?'Volver a pendiente':'Marcar OK'}: ${esc(x.titulo)}" id="c-${esc(x.id)}-${f}" data-c="${esc(x.id)}" data-f="${f}">${h?'✓ OK':'OK'}</button></li>`}
const orden=(a,b)=>(a.fecha||'9').localeCompare(b.fecha||'9')||(a.hora||'99').localeCompare(b.hora||'99')||(a.creado||'').localeCompare(b.creado||'');
const sec=(t,xs)=>xs.length?`<div class="sec"><h2>${t}</h2></div><ul>${xs.map(([x,f])=>fila(x,f)).join('')}</ul>`:'';
const vacio=(a,b)=>`<div class="empty"><strong>${a}</strong>${b}</div>`;

const prox=x=>{let f=sig(x,mas(hoy(),1));for(let i=0;f&&hecho(x,f)&&i<8;i++)f=sig(x,mas(f,1));return f};
function grupos(){const t=hoy(),all=[...items.values()].sort(orden);return{
  lev:all.filter(x=>x.repite?toca(x,t)&&!hecho(x,t):!x.hecho&&x.fecha&&x.fecha<=t).map(x=>[x,t]),
  pen:all.filter(x=>x.repite?!toca(x,t):!x.hecho&&(!x.fecha||x.fecha>t)).map(x=>[x,x.repite?prox(x)||x.fecha:x.fecha||t]).sort((a,b)=>(a[0].fecha?a[1]:'9').localeCompare(b[0].fecha?b[1]:'9')||(a[0].hora||'99').localeCompare(b[0].hora||'99')),
  ok:f=>all.filter(x=>x.repite?hecho(x,f):x.hecho&&x.hechoEl&&iso(new Date(x.hechoEl))===f).map(x=>[x,f])}}
function pintar(){
  const t=hoy(),g=grupos(),ok=g.ok(t);
  $('fecha').textContent=fmt(t,{weekday:'long',day:'numeric',month:'long'});
  if(listo){$('k1').textContent=g.lev.length;$('k2').textContent=g.pen.length;$('k3').textContent=ok.length;const a=g.lev.filter(([x])=>!x.repite&&x.fecha<t).length;$('resumen').textContent=g.lev.length?(a?`Hay ${a} ${a>1?'atrasados':'atrasado'}. Empieza por ahí.`:'Esto es lo que toca hoy.'):'No tienes nada por levantar hoy.'}
  document.querySelectorAll('nav a').forEach(a=>(a.hash==='#avisos')===(vista==='avisos')?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
  $('nuevo').hidden=$('lista').hidden=vista==='avisos';$('v-avisos').hidden=vista!=='avisos';
  if(!listo||vista==='avisos')return;
  let ant='',hay=false;for(let i=1;i<=30;i++){const f=mas(t,-i),o=g.ok(f);if(o.length){hay=true;if(viejos)ant+=sec('OK · '+(i===1?'ayer':fmt(f,{weekday:'long',day:'numeric',month:'long'})),o)}}
  const h=(sec('Por levantar',g.lev)+sec('Pendiente',g.pen)+sec('OK hoy',ok)||vacio('Tu lista está libre','Di arriba qué tienes pendiente y yo lo agendo.'))+ant+(hay?`<div class="row"><button id="viejos">${viejos?'Ocultar':'Ver'} los OK anteriores</button></div>`:'');
  if($('lista').dataset.h!==h){const a=document.activeElement?.id;$('lista').innerHTML=h;$('lista').dataset.h=h;if(a&&$('lista').querySelector('#'+CSS.escape(a)))$(a).focus({preventScroll:true})}
}
const ruta=()=>{vista=location.hash==='#avisos'?'avisos':'lista';pintar();scrollTo(0,0)};
window.atras=()=>{if($('ed').open){$('ed').close();return true}if(vista==='avisos'){location.hash='lista-hoy';return true}return false};
$('lista').onclick=e=>{const c=e.target.closest('[data-c]'),t=e.target.closest('[data-e]');
  if(c){const id=c.dataset.c,f=c.dataset.f,h=marcar(id,f);if(salvar()&&h)toast('OK: '+items.get(id).titulo,()=>{marcar(id,f);salvar()});return}
  if(e.target.id==='viejos'){viejos=!viejos;return pintar()}
  if(t){const x=items.get(t.dataset.e);if(!x)return;editId=x.id;$('e-titulo').value=x.titulo;$('e-fecha').value=x.fecha||'';$('e-hora').value=x.hora||'';$('e-antes').value=String(x.antes||0);$('e-rep').value=x.repite||'';$('e-nota').value=x.nota||'';$('ed').showModal()}};
$('ed-f').onsubmit=e=>{e.preventDefault();const h=$('e-hora').value,r=$('e-rep').value,titulo=$('e-titulo').value.trim();if(!titulo)return;
  cambiar(editId,{titulo,fecha:$('e-fecha').value||(h||r?hoy():''),hora:h,antes:+$('e-antes').value,repite:r,nota:$('e-nota').value.trim()});$('ed').close();if(salvar())toast('Cambios guardados')};
$('e-cancel').onclick=()=>$('ed').close();$('e-del').onclick=()=>{$('ed').close();eliminar(editId)};

const est=m=>{$('n-est').textContent=m};
const cuando=x=>[x.fecha?(x.fecha===hoy()?'hoy':x.fecha===mas(hoy(),1)?'mañana':fmt(x.fecha,{weekday:'long',day:'numeric',month:'long'})):'sin fecha',x.hora&&hora(x.hora),REP[x.repite]].filter(Boolean).join(', ');
function agendar(){const txt=$('n-texto').value.trim();if(!txt||!listo)return;
  const abiertos=[...items.values()].filter(x=>x.repite||!x.hecho).sort(orden),r=entender(txt,abiertos),antes=new Map(),hechas=[];
  for(const a of r.acciones){
    if(a.tipo==='crear'){const id=nuevoId(),{tipo,...c}=a;antes.set(id,null);items.set(id,ajusta({id,nota:'',hecho:false,hechoEl:'',hechos:{},pospuesto:0,creado:new Date().toISOString(),...c}));
      const x=items.get(id);hechas.push('Agendado: '+x.titulo+' · '+cuando(x)+(x.hora&&!x.repite&&dt(x.fecha,x.hora)<=new Date()?'. Esa hora ya pasó, no sonará':''))}
    else{const x=items.get(a.id);if(!antes.has(a.id))antes.set(a.id,x);
      if(a.tipo==='ok'){const f=x.repite&&!toca(x,hoy())?prox(x):hoy();if(f&&!hecho(x,f))marcar(a.id,f);hechas.push('OK: '+x.titulo)}
      else{const{tipo,id,...c}=a;if(!x.fecha&&!c.fecha)c.fecha=hoy();cambiar(id,c);hechas.push('Cambiado: '+x.titulo+' · '+cuando(items.get(id)))}}}
  for(const d of r.dudas)hechas.push('No encontré en tu lista: '+d);
  if(!hechas.length){$('n-res').hidden=true;return est('No entendí qué hay que hacer. Prueba así: mañana a las 10 llamar al proveedor.')}
  if(antes.size&&!salvar())return;
  $('n-texto').value='';est('');$('n-res').querySelector('ul').innerHTML=hechas.map(h=>'<li>'+esc(h)+'</li>').join('');$('n-res').hidden=false;
  const u=$('n-res').querySelector('button');u.hidden=!antes.size;u.onclick=()=>{for(const[id,x]of antes)x?items.set(id,x):items.delete(id);if(salvar()){$('n-res').hidden=true;est('Deshecho.')}}}
$('nuevo').onsubmit=e=>{e.preventDefault();$('n-texto').blur();agendar()};
$('mic').onclick=()=>{est('');$('n-res').hidden=true;A.escuchar()};
window.oido=t=>{if(!t)return est('No te escuché. Toca y habla otra vez.');$('n-texto').value=t;agendar()};
window.sinVoz=()=>est('Este equipo no tiene reconocimiento de voz. Instala o activa la app Google, o usa el micrófono del teclado.');

function verAviso(){$('a-hora').value=D.aviso.hora;$('a-on').checked=!!D.aviso.activo;$('a-est').textContent=D.aviso.activo?'Suena todos los días, '+hora(D.aviso.hora):'El aviso diario está apagado.'}
$('a-ok').onclick=()=>{const h=$('a-hora').value;if(!h)return $('a-hora').focus();D.aviso={activo:$('a-on').checked,hora:h};if(salvar()){verAviso();toast('Aviso diario guardado')}};
$('a-prueba').onclick=()=>{const id='prueba';items.set(id,{id,titulo:'Prueba de aviso: funciona',fecha:'',hora:'',repite:'',antes:0,nota:'',hecho:false,hechoEl:'',hechos:{},pospuesto:Date.now()+60000,creado:new Date().toISOString()});if(salvar())$('p-est').textContent='Listo. Suena en 1 minuto. Para quitarla, toca Ya está OK en el aviso.'};
$('a-aj').onclick=()=>A.ajustes();
addEventListener('hashchange',ruta);setInterval(pintar,60000);cargar();verAviso();ruta();
}
