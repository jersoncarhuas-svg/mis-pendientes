// Convierte una frase en español en acciones sobre la lista. Funciona sin internet.
(function(R){
const p2=n=>String(n).padStart(2,'0'),iso=d=>d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate());
const mas=(d,n)=>{const x=new Date(d);x.setHours(12,0,0,0);x.setDate(x.getDate()+n);return x};
const sin=s=>s.toLowerCase().replace(/[áéíóúüñ]/g,c=>'aeiouun'['áéíóúüñ'.indexOf(c)]);
const DIAS=['domingo','lunes','martes','miercoles','jueves','viernes','sabado'],MES=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const NUM={un:1,una:1,uno:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9,diez:10,once:11,doce:12,quince:15,veinte:20,treinta:30,cuarenta:40,cuarentaycinco:45,cincuenta:50,media:30};
const N='(\\d{1,2}|una|uno|un|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|quince|veinte|treinta|cuarenta|cincuenta)',num=x=>/^\d/.test(x)?+x:NUM[x];
const DIA='(lunes|martes|miercoles|jueves|viernes|sabado|domingo)';
const INF='(?:(?!(?:lugar|ayer|mujer|taller|celular|par|bar|mar|hogar|alquiler|primer|tercer|cualquier|militar|familiar|particular|escolar|titular|auxiliar|azucar|dolar|ascensor)\\b)[a-zñ]{2,}(?:ar|er|ir)(?:me|le|les|lo|la|los|las|se|nos)?|ir|ver|dar)';
const CORTE=new RegExp('\\s*(?:[;\\n]+|\\.(?=\\s|$)|(?:,|\\s)\\s*(?:y|e|luego|despues|tambien|ademas|y luego|y despues|y tambien|,)\\s+(?=(?:tambien |luego |despues )?(?:(?:tengo que|hay que|debo|recuerdame|acuerdame|avisame|agendame) |a las? \\w|(?:el |este |proximo )*(?:'+DIAS.join('|')+')\\b|hoy\\b|manana\\b|pasado manana|todos los |cada |de lunes a|en la (?:manana|tarde|noche)\\b|esta (?:tarde|noche)\\b|(?:en|dentro de) \\w+ (?:minuto|hora|dia)|(?:el|la|los|las) [^,.;]{2,40}? (?:ya )?(?:esta|estan|quedo|quedaron) (?:ok|list|hech|termin|levant)|lo del? |los? de |ya |'+INF+'\\b))|,\\s*(?=(?:'+INF+'|ya|lo de|manana|hoy|a las?)\\b))\\s*','g');

// Trabaja sobre el texto sin tildes, con las mismas posiciones que el original.
function partes(txt){const s=sin(txt),o=[];let i=0,m;CORTE.lastIndex=0;while((m=CORTE.exec(s))){if(m[0]===''){CORTE.lastIndex++;continue}o.push(txt.slice(i,m.index));i=m.index+m[0].length}o.push(txt.slice(i));return o.map(x=>x.trim()).filter(Boolean)}
function limpiar(t){return t.replace(/\b([ap])\s?\.?\s?m\b\.?/gi,'$1m').replace(/\s+/g,' ').trim()}

function leer(t,ahora){
  let s=sin(t),o={},hora=null,parte='';
  const saca=(re,f)=>{const m=re.exec(s);if(!m||(f&&f(m)===false))return false;const g=' '.repeat(m[0].length);s=s.slice(0,m.index)+g+s.slice(m.index+m[0].length);t=t.slice(0,m.index)+g+t.slice(m.index+m[0].length);return true};
  const suma=min=>{const d=new Date(ahora.getTime()+min*60000);o.fecha=iso(d);o.hora=p2(d.getHours())+':'+p2(d.getMinutes())};
  saca(new RegExp('\\b(?:(?:y )?(?:avisame|recuerdame|con aviso) )?(?:(media)|'+N+') (minutos?|horas?)(?: (?:y media ))? ?antes\\b'),m=>{const v=m[1]?30:num(m[2])*(m[3][0]==='h'?60:1);o.antes=[0,10,30,60].reduce((a,b)=>Math.abs(b-v)<Math.abs(a-v)?b:a)});
  // Repetición
  saca(/\b(?:de )?lunes a viernes\b|\b(?:todos los |los |cada )?dias? (?:laborables?|de semana|utiles?|habiles?)\b/,()=>{o.repite='laboral'})||
  saca(/\btodos los dias\b|\bcada dia\b|\bdiariamente\b|\bdiario\b/,()=>{o.repite='diario'})||
  saca(new RegExp('\\b(?:todos los|cada) '+DIA+'s?\\b'),m=>{o.repite='semanal';o._d=DIAS.indexOf(m[1])})||
  saca(/\btodas las semanas\b|\bcada semana\b|\bsemanalmente\b/,()=>{o.repite='semanal'});
  // Relativo a ahora
  saca(/\b(?:en|dentro de) (?:una )?media hora\b/,()=>suma(30))||saca(new RegExp('\\b(?:en|dentro de) '+N+' horas? y media\\b'),m=>suma(num(m[1])*60+30))||
  saca(new RegExp('\\b(?:en|dentro de) '+N+' (minutos?|horas?)\\b'),m=>suma(num(m[1])*(m[2][0]==='h'?60:1)));
  if(!o.hora){
    // Hora
    const M='(?: ?(am|pm)\\b| (?:de|en|por) la (manana|tarde|noche|madrugada)\\b)?',MM='(?::(\\d\\d)| y (media|cuarto|'+N.slice(1,-1)+')\\b| (menos cuarto)\\b)?';
    const pon=(h,mi,men,ap,la)=>{h=num(h);if(!(h>=0&&h<24))return false;let m=0;if(mi)m=mi==='cuarto'?15:/^\d/.test(mi)?+mi:NUM[mi];if(men){h--;m=45}if(m>59)return false;
      if(ap==='pm'||la==='tarde'||la==='noche'){if(h<12)h+=12;else if(la==='noche'&&h===12)h=0}else if(ap==='am'||la==='manana'||la==='madrugada'){if(h===12)h=0}else o._amb=h>0&&h<=12;hora=[h,m]};
    saca(new RegExp('\\b(?:a|para|desde|tipo|como a) las? '+N+MM+M+'(?: en punto)?'),m=>pon(m[1],m[2]||m[3],m[4],m[5],m[6]))||
    saca(new RegExp('\\b(\\d{1,2}):(\\d\\d)'+M),m=>pon(m[1],m[2],0,m[3],m[4]))||
    saca(new RegExp('\\b'+N+MM+' ?(am|pm)\\b'),m=>pon(m[1],m[2]||m[3],m[4],m[5]))||
    saca(new RegExp('\\b'+N+' (?:de|en|por) la (manana|tarde|noche)\\b'),m=>pon(m[1],0,0,0,m[2]));
    saca(/\b(?:al? )?medio ?dia\b/,()=>{if(!hora)hora=[12,0]})||
    saca(/\b(?:(?:en|por|de) la|esta|a primera hora de la) (tarde|noche|manana)\b/,m=>{parte=m[1];if(/^esta/.test(m[0]))o._hoy=1});
    // Fecha
    const h0=mas(ahora,0),w=h0.getDay();
    saca(/\bpasado manana\b/,()=>{o.fecha=iso(mas(h0,2))})||saca(/\b(?:para )?manana\b/,()=>{o.fecha=iso(mas(h0,1))})||saca(/\b(?:para )?hoy(?: dia)?\b/,()=>{o.fecha=iso(h0)})||
    saca(new RegExp('\\b(?:en|dentro de) '+N+' (dias?|semanas?)\\b'),m=>{o.fecha=iso(mas(h0,num(m[1])*(m[2][0]==='s'?7:1)))})||
    saca(new RegExp('\\b(?:para |hasta )?(?:el )?(?:'+DIA+' )?(\\d{1,2}|primero) de ('+MES.join('|')+'|setiembre)(?: del? (\\d{4}))?\\b'),m=>{const me=m[3]==='setiembre'?8:MES.indexOf(m[3]),dd=m[2]==='primero'?1:+m[2];let d=new Date(m[4]?+m[4]:h0.getFullYear(),me,dd,12);if(d.getMonth()!==me||!dd)return false;if(!m[4]&&iso(d)<iso(h0))d=new Date(d.getFullYear()+1,me,dd,12);o.fecha=iso(d)})||
    saca(new RegExp('\\b(?:para |hasta )?(?:del |el |este |proximo |el proximo |la proxima semana el )?'+DIA+'(?: que viene| proximo| de la proxima semana)?(?: (\\d{1,2})(?! ?(?:am|pm|:)))?\\b'),m=>{let n=(DIAS.indexOf(m[1])-w+7)%7;if(!n&&/proxim|que viene/.test(m[0]))n=7;let d=mas(h0,n);if(m[2])for(let i=0;i<70;i++){const e=mas(h0,i);if(e.getDate()===+m[2]&&e.getDay()===DIAS.indexOf(m[1])){d=e;break}}o.fecha=iso(d)})||
    saca(/\b(?:para |hasta )?el (?:dia )?(\d{1,2})\b(?! ?(?:%|soles|por))/,m=>{const dd=+m[1];if(dd<1||dd>31)return false;for(let i=0;i<63;i++){const e=mas(h0,i);if(e.getDate()===dd){o.fecha=iso(e);break}}})||
    saca(/\b(?:para )?la (?:proxima semana|semana que viene|otra semana)\b/,()=>{o.fecha=iso(mas(h0,((8-w)%7)||7))})||
    saca(/\b(?:a |para )?fin(?:es)? de mes\b/,()=>{o.fecha=iso(new Date(h0.getFullYear(),h0.getMonth()+1,0,12))})||
    saca(/\bsin fecha\b/,()=>{o.fecha=''});
    if(o._d!==undefined&&!o.fecha)o.fecha=iso(mas(h0,(o._d-w+7)%7));
    if(o._hoy&&o.fecha===undefined)o.fecha=iso(h0);
    if(hora){let[h,m]=hora;if(o._amb){if(parte==='tarde'||parte==='noche'){if(h<12)h+=12}else if(parte!=='manana'){if(h<7)h+=12;else if(h<12&&(o.fecha===undefined||o.fecha===iso(h0))&&!o.repite&&h*60+m<=ahora.getHours()*60+ahora.getMinutes()&&(h+12)*60+m>ahora.getHours()*60+ahora.getMinutes())h+=12}}
      o.hora=p2(h)+':'+p2(m);if(o.fecha===undefined&&!o.repite&&h*60+m<=ahora.getHours()*60+ahora.getMinutes())o.fecha=iso(mas(h0,1))}
    else if(parte)o.hora={manana:'09:00',tarde:'15:00',noche:'19:00'}[parte];
  }
  delete o._d;delete o._hoy;delete o._amb;
  // Título: lo que queda, sin muletillas
  let k=t.replace(/\s+/g,' ').trim(),a;
  do{a=k;k=k.replace(/^(?:[,.:;¿?¡!-]+|(?:oye|ok|bueno|mira|por favor|y|e|que|también|tambien|luego|después|despues|además|ademas|entonces)\b|(?:recu[ée]rdame|recordarme|acu[ée]rdame|av[íi]same|ag[ée]ndame|agenda|agendar|an[óo]tame|anota|apunta|ap[úu]ntame|ponme|pon|agrega|crea)\b(?: (?:que|un pendiente|una tarea|el pendiente|un recordatorio))?|(?:ya )?(?:tengo|tenemos|hay) que\b|(?:debo|necesito|quiero|tengo pendiente|un pendiente|pendiente)\b(?! de\b)|(?:para|de|a|en)(?= *$))\s*/i,'').replace(/(?:\s+|^)(?:,|\.|y|e|para|a|de|en|el|la|que|por favor|por|como|desde)$/i,'').replace(/[,.;:\s]+$/,'')}while(k!==a);
  o.titulo=k?k[0].toUpperCase()+k.slice(1):'';return o}

const VACIAS=new Set('el la los las lo un una de del al a en y con por para que ya esta estan quedo ok listo lista hecho hecha hechos terminado terminada levantado levantada hice termine pendiente tema se me le mi mis fue'.split(' '));
const raiz=w=>{w=w.replace(/^qu/,'k').replace(/(?:arlas|arlos|arlo|arla|arle|ar|er|ir|e|o|a|as|os|es|s|ue|ado|ada|ido)$/,'').replace(/gu$/,'g').replace(/qu$/,'c');return w.slice(0,5)};
const claves=s=>sin(s).split(/[^a-zñ0-9]+/).filter(w=>w&&!VACIAS.has(w)).map(raiz).filter(Boolean);
function buscar(txt,lista){const q=claves(txt);if(!q.length)return null;let b=null,m=0;for(const x of lista){const k=claves(x.titulo),n=q.filter(w=>k.includes(w)).length,v=n/q.length+n/(k.length||1)/10;if(n&&n/q.length>=.5&&v>m){m=v;b=x}}return b}

R.entender=function(txt,lista,ahora){ahora=ahora||new Date();
  const ac=[],no=[];let fecha,prev=null,libres=lista.slice(),cola=null;
  for(const seg of partes(limpiar(txt))){const s=sin(seg);
    const fin=/\b(?:ya )?(?:esta|estan|quedo|quedaron) (?:ok|okey|listo|lista|listos|listas|hech[oa]s?|terminad[oa]s?|levantad[oa]s?|pagad[oa]s?)\b/.test(s)||/^ya (?!tengo que|debo|es hora|toca)/.test(s)||/(?:^| )(?:ok|okey|listo|levantado|terminado)$/.test(s);
    if(fin){const x=buscar(seg.replace(/okey/gi,'ok'),libres);if(x){ac.push({tipo:'ok',id:x.id});libres=libres.filter(y=>y!==x)}else no.push(seg);continue}
    const c=/^(?:por favor )?(?:cambia(?:me)?|cambiar|pasa(?:me)?|mueve|reprograma|posterga)\b/.exec(s);
    if(c){const l=leer(seg.slice(c[0].length),ahora),x=buscar(l.titulo,libres);if(x&&(l.fecha!==undefined||l.hora||l.repite)){const a={tipo:'cambiar',id:x.id};for(const k of['fecha','hora','repite','antes'])if(l[k]!==undefined)a[k]=l[k];ac.push(a);continue}if(!x||/^(?:cambia|mueve|reprograma|posterga)/.test(s.trim())){no.push(seg);continue}}
    const l=leer(seg,ahora);
    if(!l.titulo){ // solo fecha u hora: completa al anterior o al siguiente
      if(prev&&l.hora&&!prev.hora){for(const k of['fecha','hora','repite','antes'])if(l[k]!==undefined)prev[k]=l[k]}else cola={...cola,...l};if(l.fecha!==undefined)fecha=l.fecha;continue}
    const a={titulo:l.titulo.slice(0,200),fecha:l.fecha,hora:l.hora,repite:l.repite,antes:l.antes};
    if(cola){for(const k of['fecha','hora','repite','antes'])if(a[k]===undefined)a[k]=cola[k];cola=null}
    if(l.fecha!==undefined)fecha=l.fecha;else if(a.fecha===undefined||(fecha!==undefined&&l.hora))a.fecha=fecha!==undefined?fecha:a.fecha;
    prev={tipo:'crear',titulo:a.titulo,fecha:a.fecha===undefined?iso(ahora):a.fecha,hora:a.hora||'',repite:a.repite||'',antes:a.antes||0};ac.push(prev)}
  return{acciones:ac,dudas:no}};
R.entender.leer=(t,a)=>leer(limpiar(t),a);R.entender.partes=t=>partes(limpiar(t));
})(typeof window==='undefined'?module.exports:window);
