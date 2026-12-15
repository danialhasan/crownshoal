"""Run real approvals against two synthetic rooms, optionally carried over from the last release."""
from pathlib import Path
import concurrent.futures as futures
import json, os, subprocess, sys, tempfile
import urllib.request as http
from urllib.error import HTTPError
from clock import Match
from runtime import service

base='http://127.0.0.1:47973/'
os.umask(0o077)
# Keep seat credentials in the test process. The planner receives just the public chart.
planner="""
import {createInterface} from 'node:readline'
import {campaignDraft,existingCampaign,reviewKey} from './release/src/campaignOrders.ts'
for await(const input of createInterface({input:process.stdin})){
 const {game:g,p}=JSON.parse(input)
 const existing=existingCampaign(g,p)
 const options={style:existing??'division',cities:true,reserves:true,launch:true}
 const d=campaignDraft(g,p,options)
 if(d.warning)throw Error('Unexpected refusal')
 console.log(JSON.stringify(d.orders.length?{type:'approvePlan',options,turn:g.turn,
   review:reviewKey(d),finishTurn:!!existing&&g.round>1}:null))
}
"""
def request(body):
 req=http.Request(base+'api',data=json.dumps(body).encode(),headers={'Content-Type':'application/json','Origin':base.rstrip('/')})
 try:
  with http.urlopen(req,timeout=10) as response:
   return response.status
 except HTTPError as error:
  return error.code
def prepare(n):
 match=Match(base,n)
 g=match.send(0,'poll')['room']['game']
 p=match.old
 units=[u for u in g['units'] if u['p']==p]
 centers=[c['id'] for c in g['cells'] if c.get('city') and c.get('owner')==p]
 assert units and centers and g['settings'].get('strongholds') and g['active']==p,(len(units),len(centers),g['settings'].get('strongholds'),g['active']==p)
 match.send(0,'play',action=dict(type='groupOrder',order=dict(job='control',members=[u['id'] for u in units],fire='return',radius=3,targets=centers[:1])))
 group=match.room['game']['players'][p]['groups'][0]
 match.send(0,'play',action=dict(type='division',id=group['id'],division=dict(name='East',cities=centers,mode='auto',roe='return')))
 return match
def exercise(m,plan):
 n=len(m.keys)
 g=m.room['game']
 turn=g['turn']
 count=combined=races=0
 for step in range(2*n+1):
  p=g['active']
  i=m.ids.index(p)
  chart=m.send(i,'poll')['room']
  g=chart['game']
  assert g['turn']==turn+step and p==chart['you']
  assert not any('campaignTurn' in s or 'groups' in s or 'production' in s or 'reports' in s for s in g['players'] if s['id']!=p)
  plan.stdin.write(json.dumps(dict(game=g,p=p))+'\n')
  plan.stdin.flush()
  action=json.loads(plan.stdout.readline())
  if action:
   body=dict(op='play',client='frontiers',code=chart['code'],key=m.keys[i],rev=chart['rev'],action=action)
   if step<2 or (action['finishTurn'] and combined==0):
    assert request({**body,'action':{**action,'review':'expired'}})==400
    fresh=m.send(i,'poll')['room']
    assert fresh['game']==g and fresh['rev']==chart['rev']
    # A stale retry must never spend twice or end a second turn.
    with futures.ThreadPoolExecutor(2) as pool: statuses=sorted(pool.map(request,[body,body]))
    assert statuses==[200,400],statuses
    races+=1
    m.send(i,'poll')
   else:
    m.send(i,'play',action=action)
   count+=1
   combined+=int(action['finishTurn'])
   if not action['finishTurn']:
    latest=m.room['game']
    me=latest['players'][p]
    assert me['campaignTurn']==g['turn']
    if step==0:
     assert action['options']['style']=='support'
     prev=g['players'][p]['groups'][0]
     group=me['groups'][0]
     assert all(prev[k]==group[k] for k in ['job','targets','division','fire','id'])
    assert request({**body,'rev':m.room['rev']})==400
    assert m.send(i,'poll')['room']['game']==latest
  if not action or not action['finishTurn']:
   m.send(i,'play',action=dict(type='end'))
  g=m.room['game']
  assert g['turn']==turn+step+1 and g['winner'] is None
 assert races>=2 and count>=n and combined>0
 print(f'PASS {n} players, {count} approvals, {combined} combined turns, {races} racing requests, saved Control orders and private views',flush=True)

with tempfile.TemporaryDirectory(prefix='crownshoal-orders-') as db:
 prior=Path(sys.argv[1]).resolve(strict=True) if len(sys.argv)>1 else Path('.')
 with service(db,prior,json.loads((prior/'package.json').read_text())['version']):
  matches=[prepare(n) for n in [5,8]]
 with service(db),subprocess.Popen(['node','--experimental-strip-types','--disable-warning=ExperimentalWarning','--input-type=module','-e',planner],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True) as plan:
  try:
   for m in matches:
    expected=m.room['game']
    assert m.send(0,'poll')['room']['game']==expected
    exercise(m,plan)
  finally:
   plan.stdin.close()
   plan.wait(timeout=5)
