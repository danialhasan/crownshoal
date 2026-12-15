"""Run the local Worker on isolated SQLite data, then shut it down."""
from pathlib import Path
import contextlib,os,signal,subprocess as sp,time,urllib.request as http
Path('proof').mkdir(exist_ok=True)
@contextlib.contextmanager
def service(folder,root=".",version="2.8.0",port=47973):
 origin=f"http://127.0.0.1:{port}/"
 with open('proof/restart-wrangler.log','a') as output:
  process=sp.Popen(['node_modules/.bin/wrangler','dev','--local','--ip','127.0.0.1','--port',str(port),'--inspector-port','0','--show-interactive-dev-session=false','--log-level','warn','--persist-to',folder],cwd=root,stdout=output,stderr=output,start_new_session=True,env=dict(os.environ,WRANGLER_SEND_METRICS='false'))
  try:
   for _ in range(80):
    assert process.poll() is None,'Could not launch Worker'
    try:
     with http.urlopen(origin,timeout=2) as page:
      assert page.headers['X-Crownshoal-Version']==version
      break
    except OSError:time.sleep(.15)
   else:raise TimeoutError('local worker not ready')
   yield
  finally:
   if process.poll() is None:
    os.killpg(process.pid,signal.SIGTERM)
    try:process.wait(4)
    except sp.TimeoutExpired:
     os.killpg(process.pid,signal.SIGKILL);process.wait()
