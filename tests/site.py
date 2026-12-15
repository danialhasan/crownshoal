"""Check the published client, notes, fonts and game assets without joining any rooms."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from urllib.request import urlopen, Request
from urllib.parse import quote
import sys, re, hashlib
site=Path(__file__).resolve().parents[1]/'app/dist'
base=sys.argv[1].rstrip('/')+'/'
assert re.fullmatch(r'https://crownshoal[.][a-z0-9-]+[.]workers[.]dev/|http://127[.]0[.]0[.]1:[0-9]+/',base)
hero=(site/'harbor.webp').read_bytes()
image='assets/harbor-'+hashlib.sha256(hero).hexdigest()[:16]+'.webp'
assert (site/image).read_bytes()==hero
for name in ['index.html','classic.html','practice.html','sandbox.html','notes.css']:
 assert image in (site/name).read_text(),name
def verify(path):
 name=path.relative_to(site).as_posix()
 endpoint=base+quote('' if name=='index.html' else name)
 req=Request(endpoint,headers={'User-Agent':'CrownshoalReleaseCheck/2.6','Accept-Encoding':'identity'})
 with urlopen(req,timeout=15) as response:
  assert response.status==200 and response.url==endpoint, name
  assert response.read()==path.read_bytes(), name
  if name==image:
   assert 'immutable' in response.headers['cache-control'] and 'no-store' not in response.headers['cache-control'],name
  if path.suffix=='.html':
   assert 'no-store' in response.headers['cache-control'],name
   assert 'noindex' in response.headers['x-robots-tag'],name
   assert response.headers['content-security-policy'],name
 return name
with ThreadPoolExecutor(max_workers=4) as workers:
 files=list(workers.map(verify,[f for f in site.rglob('*') if f.is_file() and f.name!='_headers']))
print('PASS',len(files),'public files match local release bytes, including all HTML entry points')
