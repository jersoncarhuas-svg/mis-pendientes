"""Arma docs/ (la página de GitHub) a partir de web/ (la app). Uso: python3 github/armar.py"""
import hashlib,json,pathlib,re,shutil
R=pathlib.Path(__file__).resolve().parent.parent;W,G,D=R/'web',R/'github',R/'docs';D.mkdir(exist_ok=True)
NOMBRE=(G/'nombre.txt').read_text().strip()  # para cambiar el nombre, edita github/nombre.txt
def cambia(s,pares):
    for a,b in pares:
        assert s.count(a)>=1,'No encontré: '+a[:60]
        s=s.replace(a,b)
    return s
h=(W/'index.html').read_text()
i=h.index('<meta name="claude:search"');h=h[:i]+h[h.index('\n',i)+1:]
i=h.index('<script type="module">const h=self.claude');h=h[:i]+h[h.index('</script>',i)+9:]
FB='https://www.gstatic.com/firebasejs/10.12.2/firebase-'
h=cambia(h,[('<link rel="stylesheet"','<meta name="robots" content="noindex"><meta name="theme-color" content="#07202d"><link rel="manifest" href="manifest.json"><link rel="apple-touch-icon" href="icono-180.png"><link rel="icon" href="icono-192.png">\n<link rel="stylesheet"'),
 ('</style>','#entrar{position:fixed;inset:0;z-index:20;background:var(--head);color:#fff;display:grid;place-content:center;justify-items:center;text-align:center;gap:14px;padding:24px}#entrar img{width:96px;border-radius:24px}#entrar p{color:var(--ice);max-width:320px}#entrar button{min-height:56px;padding:0 28px;border-radius:18px;background:var(--btn);color:#fff;font-weight:700}\n</style>'),
 ('<header>','<div id="entrar"><img src="icono-192.png" alt=""><h1>Mis pendientes</h1><p id="en-m" role="status">Cargando…</p><button id="en-b" hidden>Entrar con Google</button><p class="ver" style="font-size:14px"></p></div>\n<header>'),
 ('la cuenta de Google que conectaste a Claude','la misma cuenta de Google con la que entras aquí'),
 ('deja esa pestaña abierta.</p></div>','deja esa pestaña abierta.</p></div><div class="ca"><h2>Probar micrófono</h2><p>Graba 4 segundos y te los hace escuchar. No se guarda ni se envía.</p><p id="voz-n" hidden style="margin-top:8px">Cuando usas el botón rosado, tu audio va a Gemini, de Google, para pasarlo a texto. En su plan gratis, Google puede usarlo para mejorar sus productos.</p><p id="pru-res" role="status" style="font-weight:600;color:var(--ink);margin-top:8px"></p><button class="big" id="pru-mic">Probar micrófono</button></div><button class="big" id="salir" style="background:#e6eff3;color:var(--ink)">Cerrar sesión</button><p class="ver" style="text-align:center;color:var(--soft);font-size:14px;margin-top:14px"></p>'),
 ('<script src="entender.js">',''.join(f'<script src="{FB}{m}-compat.js"></script>' for m in('app','auth','firestore'))+'<script src="config.js"></script><script src="voz.js"></script><script src="nube.js"></script><script src="entender.js">')])
(D/'index.html').write_text(h.replace('Mis pendientes',NOMBRE.replace('&','&amp;').replace('<','&lt;')))
j=cambia((W/'app.js').read_text(),[("URLAPP='https://claude.ai/artifact/2zfgGW98JDKZ17szywwGjE'","URLAPP=NUBE.url"),
 ("String(e.description||'').includes(URLAPP)","/Mis pendientes[^]*https:\\/\\//.test(e.description||'')"),
 ("const porque=","Object.assign(ERR,NUBE.err);const porque="),
 ("Hola, Jerson'","Hola'+NUBE.nombre"),("'Buenos días, Jerson'","'Buenos días'+NUBE.nombre"),("'Buenas tardes, Jerson'","'Buenas tardes'+NUBE.nombre"),("'Buenas noches, Jerson'","'Buenas noches'+NUBE.nombre")])
js=NOMBRE.replace('\\','').replace("'",'’')
j=j.replace('Mis pendientes',js).replace('/'+js+'[^]*','/(?:Mis pendientes|'+re.escape(js).replace('\\ ',' ')+')[^]*').replace('/^Aviso de prueba de '+js+'/','/^Aviso de prueba de /')
(D/'app.js').write_text(j)
for f in(W/'entender.js',G/'nube.js',G/'voz.js',G/'config.js'):shutil.copy(f,D/f.name)
(D/'manifest.json').write_text('{"name":'+json.dumps(NOMBRE,ensure_ascii=False)+',"short_name":'+json.dumps(NOMBRE[:14].strip() if len(NOMBRE)>14 else NOMBRE,ensure_ascii=False)+',"start_url":"./","scope":"./","display":"standalone","background_color":"#07202d","theme_color":"#07202d","icons":[{"src":"icono-192.png","sizes":"192x192","type":"image/png"},{"src":"icono-512.png","sizes":"512x512","type":"image/png","purpose":"any maskable"}]}')
(D/'.nojekyll').write_text('')
# Cada cambio lleva un número propio: el navegador no usa una copia vieja y la app se actualiza sola.
import datetime
v=hashlib.sha1(b''.join((D/f).read_bytes() for f in('index.html','app.js','nube.js','voz.js','entender.js','config.js'))).hexdigest()[:8]
f=D/'version.json';ant=json.loads(f.read_text()) if f.exists() else {'v':'','n':3}
n=ant['n'] if ant['v']==v else ant['n']+1
f.write_text(json.dumps({'v':v,'n':n}))
h=(D/'index.html').read_text()
for x in('app.js','nube.js','voz.js','entender.js','config.js'):h=h.replace(f'src="{x}"',f'src="{x}?v={v}"')
h=h.replace('</head>',f'<script>window.VERSION={{v:"{v}",n:{n}}}</script></head>',1)
(D/'index.html').write_text(h)
