"""Use a disposable Worker and SQLite directory for every test."""
from clock import Match
from runtime import service
from urllib import request,error
import json, tempfile, concurrent.futures
origin='http://127.0.0.1:47973/'

def raw(**data):
 q=request.Request(origin+'api',data=json.dumps(dict(client='frontiers',**data)).encode(),
                   headers={'Content-Type':'application/json','Origin':origin[:-1]})
 try:
  with request.urlopen(q,timeout=10) as r:
   return r.status,json.load(r)
 except error.HTTPError as e:
  return e.code,json.load(e)
def stale(**data):
 status,reply=raw(**data)
 assert status==409 and 'Refresh' in reply['error']
def snapshot(m):
 views=[]
 for i in range(len(m.keys)):
  v=m.send(i,'poll')['room']
  g=v['game']
  assert v['you']==m.ids[i] and g['settings']['roster'] and 'trial' not in g['settings']
  assert not any('digest' in s or 'transfer' in s for s in v['seats'])
  assert all(u['p']==v['you'] or u['at'] in v['visible'] for u in g['units'])
  assert all(p['id']==v['you'] or ('survey' not in p and not p.get('seen')) for p in g['players'])
  assert 'supplyBySeat' not in v
  views.append((v['rev'],v['deadline'],v['you'],v.get('supply'),v['host'],g))
 return views

with tempfile.TemporaryDirectory(prefix='crownshoal-roster-') as db:
 with service(db):
  status,fresh=raw(op='create',unitRules=1,name='Cedar',house=0,settings=dict(mode='beacon',size='normal',roster=True,
     raids='off',terrain='islands',difficulty='normal',pace='live',strongholds=True,era='ready'))
  assert status==200
  code=fresh['room']['code']
  stale(op='join',code=code,name='Willow',house=1)
  status,joined=raw(op='join',unitRules=1,code=code,name='Willow',house=1)
  assert status==200 and len(joined['room']['seats'])==2
  print('PASS old tab cannot take a new seat')
  rooms=[Match(origin,n,roster=True,era='ready',logistics=True,atlas={'version':1,'water':0,'relief':0}) for n in (5,8)]
  for m in rooms:
   code=m.room['code']
   stale(op='poll',code=code,key=m.keys[0])
   g=m.send(0,'poll')['room']['game']
   p=m.old
   own=[u for u in g['units'] if u['p']==p]
   assert len(own)==9
   assert set(u['kind'] for u in own)=={'scout','engineer','jet','drone','destroyer','awacs','skyguard','recovery','railgun'}
   action=dict(type='survey',turn=g['turn'],sector=1)
   def submit():
    return raw(op='play',code=code,key=m.keys[0],rev=m.room['rev'],unitRules=1,action=action)[0]
   with concurrent.futures.ThreadPoolExecutor(2) as pool:
    assert sorted(pool.map(lambda _:submit(),range(2)))==[200,400]
   g=m.send(0,'poll')['room']['game']
   assert g['players'][p]['survey']['sector']==1
   at=next(c['id'] for c in g['cells'] if c.get('city',{}).get('capital')==p)
   m.send(0,'play',action=dict(type='train',kind='awacs',at=at))
   transfer=m.send(1,'transfer')['transfer']
   stale(op='claim',code=code,transfer=transfer)
   status,claimed=raw(op='claim',code=code,unitRules=1,transfer=transfer)
   assert status==200 and claimed['room']['you']==m.peer
   m.keys[1]=claimed['key']
   assert raw(op='claim',code=code,unitRules=1,transfer=transfer)[0]==400
  before=[snapshot(m) for m in rooms]
 with service(db):
  assert before==[snapshot(m) for m in rooms]
  for m in rooms:
   g=m.send(0,'poll')['room']['game']
   assert len([u for u in g['units'] if u['p']==m.old])==10
   assert g['players'][m.old]['survey']['sector']==1
   m.send(0,'play',action=dict(type='end'))
   assert m.room['game']['turn']==m.turn+1
   assert 'survey' not in m.room['game']['players'][m.old]
   print('PASS',len(m.ids),'seats, duplicate submit, privacy, transfer, restart, recruitment and new turn')

