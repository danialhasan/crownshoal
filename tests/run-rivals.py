"""From the package root run python3 tests/run-rivals.py DIRECTORY [FIRST_MAP] [COUNT]."""
from pathlib import Path
from subprocess import run
from concurrent.futures import ThreadPoolExecutor
import os, sys, json, statistics
from collections import Counter
target=Path(sys.argv[1])
target.mkdir(parents=True, exist_ok=False)
first,count = (map(int,sys.argv[2:]) if len(sys.argv)>2 else (0,72))
workers=min(os.cpu_count() or 1,12,count)
def worker(i):
    with (target/f'{i}.out').open('w') as log, (target/f'{i}.err').open('w') as err:
        run(['node','--experimental-strip-types','tests/rival-study.mjs',str(i),str(workers),str(first),str(count)],stdout=log,stderr=err,check=True)
with ThreadPoolExecutor(workers) as pool:
    list(pool.map(worker,range(workers)))
rows=[json.loads(l) for f in target.glob('*.out') for l in f.open()]
assert len(rows)==5*count
for i in range(first,first+count):
    games=[g for g in rows if g['i']==i]
    assert len(games)==5 and len(set(g['seed']for g in games))==1
    assert all(len(g['obs'])==8 and sum(o['win']for o in g['obs'])==1 and g['obs'][g['winner']]['win'] for g in games)
    for policy in ['campaign','legacy']:
        a,b=[g for g in games if g['arm']==policy]
        assert all(sum(o['policy']=='new' for o in g['obs'])==4 for g in [a,b])
        assert all({x['policy'],y['policy']}=={'new',policy} for x,y in zip(a['obs'],b['obs']))
    g,=[g for g in games if g['arm']=='mixed']
    assert len(set(o['style'] for o in g['obs']))==6 and all(o['policy']=='new' for o in g['obs'])
for policy in ['campaign','legacy','mixed']:
    games=[g for g in rows if g['arm']==policy]
    for mode in ['total','conquest','score','beacon','works','ready']:
        q=[g for g in games if mode in ('total',g['mode'],g['era'])]
        if not q: continue
        wins=sum(g['obs'][g['winner']]['policy']=='new' for g in q)
        print(policy, mode, wins,'/',len(q), 'rounds',round(statistics.mean(g['round']for g in q),1))
    obs=[o for g in games for o in g['obs'] if o['policy']=='new']
    buys=sum((Counter(o['buys'])for o in obs),Counter())
    print('Recruits',buys)
    if policy=='mixed':
        print('Median types',statistics.median(len({k for o in g['obs'] for k in o['buys']}) for g in games))
        for style in sorted(set(o['style']for o in obs)):
            group=[o for o in obs if o['style']==style]
            print(style,sum(o['win'] for o in group),'/',len(group),sum((Counter(o['buys']) for o in group),Counter()).most_common(5))

