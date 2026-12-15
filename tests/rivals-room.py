"""One disposable multiplayer game with two humans and six mixed bots."""
from runtime import service
from urllib import request
import json, time, tempfile
port=47994
origin=f'http://127.0.0.1:{port}'
def send(op, **data):
    body=json.dumps(dict(client='frontiers',unitRules=1,op=op,**data)).encode()
    req=request.Request(origin+'/api',data=body,headers={'Content-Type':'application/json','Origin':origin})
    with request.urlopen(req,timeout=10) as response:
        return json.load(response)
def lineup(room):
    assert room['game']['campaignRivals']
    assert 'plan' not in room and 'plan' not in room['game']
    return {p['id']:p['rival'] for p in room['game']['players'] if p['bot']}
with tempfile.TemporaryDirectory(prefix='rivals-room-') as db:
    with service(db,port=port):
        host=send('create',name='Host',house=0,settings=dict(roster=True,mode='score',size='normal',strongholds=True,
            terrain='islands',raids='off',difficulty='normal',pace='open',era='works',rivals='mixed'))
        code=host['room']['code']
        guest=send('join',code=code,name='Guest',house=1)
        room=send('ready',code=code,key=guest['key'],rev=guest['room']['rev'],ready=True)['room']
        room=send('bot',code=code,key=host['key'],rev=room['rev'],count=6)['room']
        room=send('start',code=code,key=host['key'],rev=room['rev'])['room']
        profiles=lineup(room)
        assert set(profiles.values())=={'briar','crown','kestrel','forge','vesper','rook'}
        keys={room['you']:host['key'],send('poll',code=code,key=guest['key'])['room']['you']:guest['key']}
        while room['game']['active'] in keys:
            room=send('play',action={'type':'end'},code=code,rev=room['rev'],key=keys[room['game']['active']])['room']
        time.sleep(1.1)
        room=send('poll',code=code,key=host['key'])['room']
        turn=room['game']['turn']
    with service(db,port=port):
        deadline=time.monotonic()+120
        while True:
            assert time.monotonic()<deadline
            room=send('poll',code=code,key=host['key'])['room']
            assert lineup(room)==profiles and room['game']['turn']>=turn
            if room['game']['active'] in keys: break
            time.sleep(.25)
        seat=room['game']['active']
        final=send('play',action={'type':'end'},code=code,key=keys[seat],rev=room['rev'])['room']
        assert final['game']['turn']==room['game']['turn']+1
        print('PASS six different Campaign bots, restart and return to a human on a local Worker')

