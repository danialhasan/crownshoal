"""Test only loopback reports and isolated local Worker data. No real screen text or seats."""
import concurrent.futures, json, os, sqlite3, tempfile, uuid
from pathlib import Path
from urllib import request, error
from runtime import service
import contextlib
@contextlib.contextmanager
def local_reports(storage):
 # Each simulated edge starts with its own local IP allowance, but reopens the very same DO data.
 v3=Path(storage)/'v3'
 if (v3/'ratelimit').is_dir():(v3/'ratelimit').rename(v3/('ratelimit-'+uuid.uuid4().hex))
 with service(storage,port=port):yield
os.umask(0o077)
port=47977
base=f'http://127.0.0.1:{port}'
def sample(**kwargs):
 return {'id':str(uuid.uuid4()),'category':'bug','message':'The timer was hard to find.','screen':'match','version':'2.7.6',**kwargs}
def post(item,origin=base,kind='application/json',path='/feedback',site='same-origin',method='POST'):
 data=item if isinstance(item,bytes) else json.dumps(item,ensure_ascii=False).encode()
 headers={'Content-Type':kind,'Sec-Fetch-Site':site}
 if origin:headers['Origin']=origin
 req=request.Request(base+path,method=method,headers=headers,data=data if method=='POST' else None)
 try:
  with request.urlopen(req,timeout=8) as r:
   assert 'no-store' in r.headers['cache-control']
   assert not r.headers.get('Access-Control-Allow-Origin')
   return r.status,json.load(r)
 except error.HTTPError as e:
  body=e.read()
  assert b'message' not in body and b'ghp_' not in body
  return e.code,None
def require(status,*a,**kw):
 actual,body=post(*a,**kw)
 assert actual==status,(status,actual)
 return body
with tempfile.TemporaryDirectory(prefix='crownshoal-reports-') as db:
 one=sample()
 with local_reports(db):
  for op in ('GET','PUT','OPTIONS','DELETE'):require(405,one,method=op)
  for origin in (None,'null','https://untrusted.invalid'):require(403,one,origin=origin)
  require(403,one,site='cross-site')
  require(403,one,path='/feedback?debug=1')
  require(415,one,kind='text/plain')
  for d in [sample(name='Guest'),sample(code='private'),sample(save={}),sample(room={}),sample(screen='secret'),sample(category='anything'),sample(id='random'),sample(version='v2'),sample(message=' '),sample(message='x'*1201),b'\xff',b'{}']:
   require(400,d)
  require(429,one) # The thirteenth local JSON submission is throttled.
 with local_reports(db):
  require(400,b'{'*5401)
  for text in ['room abcd23 failed to join','room=abCD23','Try #Abcdef','Look https://example.test/','A'*48,'game '+('a1'*24),'ghp_1234','test@domain.com','api_key=bad']:
   require(422,sample(message=text))
  print('PASS same origin, bounded JSON, no extra fields, no read or edit route, private detail checks',flush=True)
 with local_reports(db):
  with concurrent.futures.ThreadPoolExecutor(4) as pool:
   results=list(pool.map(post,[one]*4))
  assert sorted(status for status,body in results)==[200,200,200,201],results
  expected={'ok':True,'receipt':one['id'][:8]}
  assert all(body==expected for status,body in results)
  require(409,{**one,'message':'A different report.'})
 with local_reports(db):
  for s in ('home','setup','lobby','match','results','sandbox','starwake','notes'):
   require(201,sample(screen=s,category='balance',message='航'*1200))
  print('PASS four simultaneous attempts created one receipt. All eight screen types accepted.',flush=True)
 with local_reports(db):
  assert require(200,one)==expected
  require(409,{**one,'category':'idea'})
  print('PASS receipt survived a process replacement and refused conflicting contents',flush=True)
 files=[]
 for f in Path(db).rglob('*Feedback/*.sqlite'):
  with sqlite3.connect(f.as_uri()+'?mode=ro',uri=True) as check:
   if check.execute('pragma table_info(feedback)').fetchall():files.append(f)
 assert len(files)==1,len(files)
 with sqlite3.connect(files[0]) as c:
  assert [v[1] for v in c.execute('pragma table_info(feedback)')]==['id','received_ms','screen','category','message','version']
  assert c.execute('select count(*) from feedback').fetchone()[0]==9
  assert c.execute('select message from feedback where id=?',(one['id'],)).fetchone()[0]==one['message']
  c.execute('update daily_limit set reports=400')
 with local_reports(db):
  require(429,sample())
  assert require(200,one)==expected
 print('PASS isolated SQLite data and daily cap with idempotent retries',flush=True)
