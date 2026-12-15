"""Exercise the real local Worker alarm on a disposable clock-shortened copy."""
from runtime import service
from pathlib import Path
from urllib import request
import tempfile,time,os,json,uuid,sqlite3,shutil
os.umask(0o077)
port=47978
origin=f'http://127.0.0.1:{port}'
with tempfile.TemporaryDirectory(prefix='crownshoal-expiry-') as tmp:
 work=Path(tmp)/'app-test'
 work.mkdir()
 for f in ('index.ts','paths.ts','wrangler.jsonc','room.ts','package.json','tsconfig.json'):
  shutil.copy2(f,work/f)
 for name in ('node_modules','app'):
  (work/name).symlink_to(Path(name).resolve(),target_is_directory=True)
 source=Path('feedback.ts').read_text()
 assert source.count('retention=30*day')==1
 (work/'feedback.ts').write_text(source.replace('retention=30*day','retention=2800'))
 db=Path(tmp)/'state'
 def count():
  for f in db.rglob('*Feedback/*.sqlite'):
   with sqlite3.connect(f.as_uri()+'?mode=ro',uri=True) as con:
    if con.execute('pragma table_info(feedback)').fetchall():
     return con.execute('SELECT count(*) FROM feedback').fetchone()[0]
 def send():
  data={'id':str(uuid.uuid4()),'screen':'notes','message':'Local expiry test','category':'other','version':'2.7.7'}
  q=request.Request(origin+'/feedback',data=json.dumps(data).encode(),headers={'Content-Type':'application/json','Origin':origin})
  with request.urlopen(q,timeout=5) as r:assert r.status==201
 with service(db,work,port=port):
  send()
  assert count()==1
  time.sleep(1.5)
  send()
  assert count()==2
  seen=[]
  for _ in range(110):
   time.sleep(.1)
   n=count()
   if not seen or n!=seen[-1]:seen.append(n)
   if n==0:break
  assert seen==[2,1,0],seen
 print('PASS two real local alarms expired only the due report, then the second. Production interval is 30 days.')
