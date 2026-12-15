"""Rehearse a Cloudflare process replacement against only synthetic, isolated rooms."""
from clock import Match
import sys,contextlib,os,signal,subprocess as sp,tempfile,time,urllib.request as http,urllib.error,json,concurrent.futures
from pathlib import Path
os.umask(0o077)
origin='http://127.0.0.1:47973/'
from runtime import service
def send(msg):
 q=http.Request(origin+'api',data=json.dumps(dict(client='frontiers',**msg)).encode(),headers={'Content-Type':'application/json'})
 try:
  with http.urlopen(q,timeout=7) as r:
   return r.status,None if r.status==204 else json.load(r)
 except urllib.error.HTTPError as e:
  return e.code,None
def snapshot(m):
 views=[]
 for i in range(len(m.keys)):
  v=m.send(i,'poll')['room']
  assert v['you']==m.ids[i]
  g=v['game']
  assert all(not s.get('digest') and 'transfer' not in s for s in v['seats'])
  assert all(u['p']==v['you'] or u['at'] in v['visible'] for u in g['units'])
  assert all(not p.get('seen') or p['id']==v['you'] for p in g['players'])
  views.append((v['rev'],v['deadline'],v['you'],v['host'],g))
 return views
with tempfile.TemporaryDirectory(prefix='crownshoal-restart-') as db:
 prior=Path(sys.argv[1]).resolve(strict=True) if len(sys.argv)>1 else None
 with service(db,prior,json.loads((prior/'package.json').read_text())['version']) if prior else service(db):
  a,b=Match(origin,5),Match(origin,8)
  a.send(0,'passHost',id=a.peer)
  a.send(1,'proposePace',pace='long')
  vote=a.room['paceVote']['id']
  a.send(2,'paceVote',proposal=vote,approve=True)
  assert a.room['deadline']==a.deadline
  before=[snapshot(a),snapshot(b)]
  assert a.room['code']!=b.room['code']
  print('Two rooms isolated, 13 seat views protected. Halting first process.',flush=True)
 with service(db):
  assert [snapshot(a),snapshot(b)]==before
  assert a.room['host']==a.peer and a.room['paceVote']['id']==vote
  print('PASS new runtime loaded both SQLite saves including all 13 boards, clock deadlines, votes and host')
  assert send(dict(code=b.room['code'],key=a.keys[0],op='poll'))[0]==400
  # Exactly one advance for two simultaneous submissions of a single revision.
  req=dict(op='play',code=b.room['code'],key=b.keys[0],rev=b.room['rev'],action={'type':'end'})
  with concurrent.futures.ThreadPoolExecutor(2) as pool: statuses=sorted(pool.map(lambda x:send(x)[0],[req,req]))
  assert statuses==[200,400],statuses
  b.send(1,'poll')
  assert b.room['game']['turn']==b.turn+1
  print('PASS duplicate end on one revision advanced once, cross-room seat rejected')
  p=dict(op='poll',code=b.room['code'],key=b.keys[1],sync=b.room['sync'],wait=True)
  with concurrent.futures.ThreadPoolExecutor(1) as pool:
   t=time.monotonic()
   task=pool.submit(send,p)
   time.sleep(.25)
   assert not task.done()
   invitation=b.send(0,'transfer')['transfer']
   assert not task.done() # The private link alone has no visible effect
   b.send(12,'claim',transfer=invitation)
   result=task.result(6)
   assert result[0]==200 and result[1]['room']['rev']==b.room['rev']
   assert 'transfer' not in result[1] and 'key' not in result[1]
   assert time.monotonic()-t<2
  print('PASS held fallback woke on change and sent only the permitted view')
  assert send(dict(op='poll',code=b.room['code'],key=b.keys[0]))[0]==400
  assert send(dict(op='claim',code=b.room['code'],transfer=invitation))[0]==400
  print('PASS previous device and already used transfer link released immediately')
