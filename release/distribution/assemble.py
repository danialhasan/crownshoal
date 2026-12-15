from pathlib import Path as P
import hashlib,json,subprocess as sp,base64,re,os,shutil,tempfile
here=P(__file__).resolve().parent
os.chdir(here)
source=here.parent
sw=here/'starwake'
dist=source/'dist'
def asset(name,suffix,data):
 if isinstance(data,str):data=data.encode()
 key=hashlib.sha256(data).hexdigest()[:16]
 dst=dist/'assets'/('starwake-'+name+'-'+key+'.'+suffix)
 if dst.exists():assert dst.read_bytes()==data
 else:dst.write_bytes(data)
 return '/assets/'+dst.name
def ship():
 sp.run(['node','build.mjs'],cwd=sw,check=True)
 html=(sw/'Play.html').read_text()
 prolog,script=html.split('<script>')
 script,epilog=script.split('</script>',1)
 def inline(name,ext,mime,d):
  nonlocal prolog
  data=(sw/'assets'/d).read_bytes()
  old='data:'+mime+';base64,'+base64.b64encode(data).decode()
  assert old in prolog
  prolog=prolog.replace(old,asset(name,ext,data))
 inline('pixel','woff2','font/woff2','pixel.woff2')
 inline('body','woff2','font/woff2','body.woff2')
 inline('scene','webp','image/webp','starwake.webp')
 inline('crown','svg','image/svg+xml','crown.svg')
 head,css=prolog.split('<style>')
 css,tail=css.split('</style>')
 cssPath=asset('deck','css',css)
 prolog=head+'<link rel="stylesheet" href="'+cssPath+'">'+tail
 # A static script reads one local, inert JSON record. No save appears in a URL or request.
 guard="""(()=>{const el=document.getElementById('expedition');if(!el||window.top===window)return;
 const cfg=JSON.parse(el.textContent);
 window.STARWAKE_RESUME=cfg.resume===true;
 window.STARWAKE_MISSION=cfg.mission;
 window.STARWAKE_SOLO=!cfg.mission;
 window.STARWAKE_NAVAL=cfg.naval===true;
 if(cfg.code&&/^[A-Z2-9]{6}$/.test(cfg.code))window.STARWAKE_SLOT='crownshoal.starwake.continuation.v1.'+cfg.code;
 else window.STARWAKE_SLOT='crownshoal.starwake.solo.v1';
})();"""
 key='"crownshoal.starwake.v1"'
 assert script.count(key)==1
 script=guard+script.replace(key,"(window.STARWAKE_SLOT||"+key+")")+";if(window.frameElement)"+P('return.js').read_text()
 path=asset('fleet','js',script)
 doc=prolog+'<script src="'+path+'"></script>'+epilog
 assert 'base64,' not in doc and '<script>' not in doc
 (dist/'starwake.html').write_text(doc)
 return prolog+'<script id="expedition" type="application/json">CONFIGURATION</script><script src="'+path+'"></script></body></html>'
def inject(doc):
 s=P('dock.ts').read_text()
 assert s.count('__VOYAGE_TEMPLATE__') == 1
 return s.replace('__VOYAGE_TEMPLATE__',json.dumps(doc))
def bundle(doc):
 app.mkdir(exist_ok=True)
 for k in ['index.html','package.json','tsconfig.json','vite.config.ts']:shutil.copy2(source/k,app/k)
 for k in ['src','public']:shutil.copytree(source/k,app/k,dirs_exist_ok=True)
 if not (app/'node_modules').exists():(app/'node_modules').symlink_to(source/'node_modules')
 main=app/'src/main.ts'
 local=app/'src/local.ts'
 local.write_text(local.read_text()+'\n'+P('local.ts').read_text())
 s=main.read_text()
 assert s.count('route(location.hash.slice(1))')==1
 s=s.replace("<div class=\"row left\">${button('study'", "<div class=\"row left\">${wakeButton()}${button('study'")
 assert s.count("case 'supply':")==1
 s=s.replace("case 'supply':","case 'starwake': crossDialog(); break\n    case 'sailAway': void openSeas(); break\n    case 'resumeSeas': void openSeas(true); break\n    case 'supply':")
 s=s.replace('route(location.hash.slice(1))',inject(doc))
 a,b=s.split('function pause() {')
 s=a+'function pause() {'+b.replace('<p>${goalText(g.settings)}</p><small>', '<p>${goalText(g.settings)}</p>${wakeButton()}<small>',1)
 s=s.replace('if (hash !== room?.code) route(hash)',"if (!document.getElementById('wake-view') && hash !== room?.code) route(hash)")
 main.write_text("import './mission.css'\n"+s)
 css=P('dock.css').read_text().replace('/harbor.webp',next('/assets/'+f.name for f in (dist/'assets').glob('starwake-scene-*.webp')))
 (app/'src/mission.css').write_text(css)
 tr=P('transfer.ts').read_text().replace('../src/rules.ts','./rules.ts')
 (app/'src/starwake-transfer.ts').write_text(tr)
 sp.run(['node_modules/.bin/vite','build','--mode','portable'],cwd=app,env=dict(os.environ,VITE_HOSTED='1'),check=True)
 shutil.copy2(app/'portable/index.html',dist/'sandbox.html')
 for f in (app/'portable/assets').iterdir():
  dst=dist/'assets'/f.name
  assert not dst.exists() or dst.read_bytes()==f.read_bytes()
  shutil.copy2(f,dst)
  if f.suffix=='.js':
   assert '__VOYAGE_TEMPLATE__' not in f.read_text()
 sp.run(['node_modules/.bin/tsc','--noEmit'],cwd=app,check=True)

def gallery(app):
  site=dist
  game=source
  text=(here/'lookbook.html').read_text()
  src=here/'lookbook.ts'
  packed=app/'lookbook.js'
  sp.run(['node_modules/.bin/esbuild',src,'--bundle','--minify','--outfile='+str(packed)],cwd=app,check=True)
  name='doctrine-'+hashlib.sha256(packed.read_bytes()).hexdigest()[:16]+'.js'
  shutil.copy2(packed,site/'assets'/name)
  text='\n'.join(line for line in text.splitlines() if 'Content-Security-Policy' not in line)
  for id,face in [('PIXEL','jersey-10-latin-400-normal'),('BODY','nunito-sans-latin-800-normal')]:
   font,=(site/'assets').glob(face+'-*.woff2')
   text=text.replace('data:font/woff2;base64,'+id,'/assets/'+font.name)
  text=text.replace('<script>ASSEMBLED</script>','<script src="/assets/'+name+'"></script>')
  text=text.replace('<div class="brand">CROWN','<a href="/" class="brand" aria-label="Crownshoal home">'+(game/'public/crown.svg').read_text()).replace('Unit artwork</span></div>','Unit artwork</span></a>')
  text=text.replace('through round 5.</div>','through round 5. <a href="/?units" class="play">Unit guide ›</a></div>')
  assert 'base64,' not in text and '<script>' not in text and 'ASSEMBLED' not in text
  (site/'doctrine.html').write_text(text)

if __name__=="__main__":
 with tempfile.TemporaryDirectory(dir=source) as name:
  app=P(name)
  bundle(ship())
  for f in (here/'notes').iterdir():shutil.copy2(f,dist/f.name)
  gallery(app)
  # Old bookmarks still open browser saves, using the same local client.
  shutil.copy2(dist/'sandbox.html',dist/'practice.html')
