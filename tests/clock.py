"""Time two new synthetic rooms on loopback or an explicitly selected Cloudflare test host."""
import sys,os
import json,time,urllib.request as request,urllib.error
class Match:
 def __init__(self,url,n,**settings):
  assert url.startswith('http://127.0.0.1:') or url=='https://'+os.environ.get('CROWNSHOAL_DOMAIN','no.invalid')+'/'
  self.url=url+'api';self.keys={};self.room={}
  self.send(0,'create',name='Host',house=0,solo=False,opponents=0,settings=dict(mode='beacon',size='normal',raids='off',terrain='islands',difficulty='normal',pace='live',strongholds=True,era='works')|settings)
  for i in range(1,n):
   self.send(i,'join',name='Guest '+str(i),house=i%6)
   self.send(i,'ready',ready=True)
  self.send(0,'start')
  self.ids=[x['id'] for name in ['Host',*['Guest '+str(i) for i in range(1,n)]] for x in self.room['seats'] if x['name']==name]
  while self.room['game']['active']!=self.ids[0]:
   self.send(self.ids.index(self.room['game']['active']),'play',action={'type':'end'})
  self.old,self.peer=self.ids[:2]
  assert self.room['host']==self.old
  assert 108000<self.room['deadline']-self.room['serverTime']<=120000
  self.deadline=self.room['deadline']
  self.turn=self.room['game']['turn']
 def send(self,i,op,**extra):
  data=dict(op=op,client='frontiers',unitRules=1,**extra)
  if self.room:data.update(code=self.room['code'],rev=self.room['rev'])
  if i in self.keys:data['key']=self.keys[i]
  req=request.Request(self.url,data=json.dumps(data).encode(),headers={'Content-Type':'application/json','User-Agent':'CrownshoalRoomTests/2.7','Origin':self.url.removesuffix('/api')})
  with request.urlopen(req,timeout=10) as res:reply=json.load(res)
  if 'key' in reply:self.keys[i]=reply['key']
  self.room=reply['room']
  return reply
 def turnover(self):
  self.send(1,'replace',id=self.old)
  assert self.room['host']==self.peer and self.room['seats'][self.old]['bot']
  for _ in range(60):
   if self.room['game']['active']!=self.old:break
   self.send(1,'poll')
   time.sleep(.25)
  assert self.room['game']['active']!=self.old
  transfer=self.send(1,'inviteBack',id=self.old)['transfer']
  self.send(10,'claim',transfer=transfer)
  assert self.room['you']==self.old and self.room['host']==self.peer and not self.room['seats'][self.old]['bot']
  assert self.room['game']['turn']==self.turn+1
  print('Verified replacement, host rights, one-time rejoin and preserved turn sequence',flush=True)
if __name__=='__main__':
 url=sys.argv[1].rstrip('/')+'/'
 one=Match(url,5,roster=True);two=Match(url,8,roster=True,era='ready',logistics=True)
 one.send(0,'passHost',id=one.peer)
 assert one.room['deadline']==one.deadline and one.room['host']==one.peer
 now=time.monotonic()
 for match in (one,two):
  match.send(1,'poll')
  assert not match.room['seats'][match.old]['away']
 print('5 with deliberate handoff, 8 with abrupt close. Waiting on the actual 60 and 120 second clocks.',flush=True)
 for s in [10,20,30,40,50,58,62,72,82,92,102,112,118,122]:
  time.sleep(max(0,now+s-time.monotonic()))
  for match in ([one,two] if s<=62 else [one]):
   match.send(1,'poll')
   if s<=50:assert not match.room['seats'][match.old]['away']
   if s>=62:assert match.room['seats'][match.old]['away']
   if s<=112:assert match.room['deadline']==match.deadline and match.room['game']['turn']==match.turn
  if s==62:
   print('Both abandoned seats can be covered after the first minute.',flush=True)
   two.turnover()
 assert one.room['host']==one.peer and one.room['game']['active']!=one.old and one.room['game']['turn']==one.turn+1
 print('PASS abandoned two-minute turn passed once, next active player has a fresh two-minute clock',flush=True)
 assert 114000<one.room['deadline']-one.room['serverTime']<=120000
 one.turnover()
 print('PASS wall-clock host handoff and abrupt close in synthetic 5 and 8 seat rooms')
