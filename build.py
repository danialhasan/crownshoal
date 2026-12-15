"""Build the complete site from the versioned release source into app/dist."""
from pathlib import Path
import json,hashlib,subprocess,shutil,os,sys
root = Path(__file__).resolve().parent
release = root/'release'
folders = ('classic','src','public','server','tools','distribution')
files = ('tsconfig.json','index.html','classic.html','vite.config.ts','package.json','package-lock.json')
app = root/'app'
os.umask(0o077)
def replace(src, old, new):
    if src.count(old)!=1: raise ValueError('Expected exactly one match: '+old[:64])
    return src.replace(old,new)
def build():
    if app.exists():
        if app.resolve().parent != root or app.is_symlink() or not (app/'.cloudflare-build').is_file():
            raise ValueError('Refusing to replace a directory outside this build.')
        shutil.rmtree(app)
    app.mkdir()
    (app/'.cloudflare-build').touch()
    for name in folders:
        shutil.copytree(release/name,app/name)
    for name in files:
        shutil.copy2(release/name,app/name)
    subprocess.run(['npm','ci','--no-audit','--no-fund','--prefer-offline'],cwd=app,check=True)
    # The home page, local play and notes all use the same artwork.
    # Give that image a content address before Vite hashes the styles.
    # Keep the original URL available to bookmarks and earlier clients.
    hero = app/'public/harbor.webp'
    image = 'assets/harbor-' + hashlib.sha256(hero.read_bytes()).hexdigest()[:16] + '.webp'
    (app/'public/assets').mkdir(exist_ok=True)
    shutil.copy2(hero,app/'public'/image)
    for entry in ('index.html','classic.html','src/ui.css','classic/src/ui.css','distribution/notes/notes.css'):
        file=app/entry
        text=file.read_text()
        assert '/harbor.webp' in text
        file.write_text(text.replace('/harbor.webp','/'+image))
    main = app/'src/main.ts'
    src = main.read_text()
    src = replace(src,"    url.protocol = location.protocol", "    url.searchParams.set('room', r.code)\n    url.protocol = location.protocol")
    src = replace(src,"        ' away. The server still needs to stay online.',", "        ' away. This room stays on Cloudflare when you close your device.',")
    # Each open tab keeps its own presence. A quiet room hibernates with no scheduled game turns.
    src = replace(src,"    ws.onopen = () => {\n      if (stream === ws) ws.send(JSON.stringify({ code: r.code, key: getKey(r.code), sync: r.sync, compact: 1, unitRules: 1 }))\n    }\n    ws.onclose = fallback",
        """    let pulse = 0, due = 0
    // A pulse and a due read can coincide. The room rejects duplicate
    // reads within 12 ms, and every valid read already gets a fresh clock.
    let sentAt = -Infinity, waitingForClock = false
    const trips: number[] = []
    const keepSeat = (first = false) => {
      if (stream === ws && ws.readyState === WebSocket.OPEN && room?.code === r.code) {
        const now = performance.now()
        if (!first && (now - sentAt < 32 || (waitingForClock && now - sentAt < 500))) return
        sentAt = now
        waitingForClock = true
        clearTimeout(pulse)
        pulse = window.setTimeout(keepSeat, 3800)
        if (first && room.game) previous = room
        ws.send(JSON.stringify({ code: r.code, key: getKey(r.code), sync: room.sync, compact: 1, unitRules: 1,
          ...(first && previous ? { baseline: 1 } : {}) }))
      }
    }
    ws.onopen = () => {
      keepSeat(true)
    }
    ws.onclose = () => {
      clearTimeout(pulse)
      clearTimeout(due)
      fallback()
    }""")
    src = replace(src,"        const data = JSON.parse(event.data)\n        if (data.room) {\n          previous = unpack(previous, data)", """        const data = JSON.parse(event.data)
        clearTimeout(due)
        // An empty response comes from our own presence read. A changed
        // board can arrive unsolicited and is never a timing sample.
        if (waitingForClock && !data.room) {
          const trip = performance.now() - sentAt
          if (trip > 0 && trip < 500) {
            trips.push(trip)
            if (trips.length > 5) trips.shift()
          }
        }
        waitingForClock = false
        if (data.room) previous = unpack(previous, data)
        if (Number.isFinite(data.next) && data.next < 3800) {
          // The server already started the interval before the update
          // crossed the network. Allow for travel on bot reads only. An
          // early arrival just gets the remaining time from the server.
          const g = previous?.game
          const allowance = data.next >= 400 && g?.winner === null && g.players[g.active]?.bot && trips.length
            ? Math.min(160, Math.max(0, Math.floor(Math.min(...trips) * 0.8) - 8)) : 0
          due = window.setTimeout(keepSeat, Math.max(40, data.next - allowance))
        }
        if (data.room && previous) {""")
    main.write_text(src)
    env=dict(os.environ)
    for k in ['VITE_HOSTED','VITE_COMMAND_TRIAL','VITE_PLAYTEST','NODE_OPTIONS']: env.pop(k,None)
    # The distributor builds the local entry once, with save recovery and expansion.
    env['VITE_HOSTED']='1'
    subprocess.run(['npm','run','build'],cwd=app,env=env,check=True)
    subprocess.run([sys.executable,'distribution/assemble.py'],cwd=app,env=env,check=True)
    site = app/'dist'
    notes=site/'Release-Notes.html'
    config=json.loads((site/'notes.json').read_text())
    assert config['version']==json.loads((app/'package.json').read_text())['version']
    (app/'notes-feedback.ts').write_text("import {installPlayerFeedback} from './src/playerFeedback.ts'\nimport './src/playerFeedback.css'\ninstallPlayerFeedback("+json.dumps(config['version'])+")\n")
    subprocess.run(['node_modules/.bin/esbuild','notes-feedback.ts','--bundle','--minify','--outfile=dist/notes-feedback.js'],cwd=app,env=env,check=True)
    doc=replace(notes.read_text(),'The computer running the game server must stay awake and connected, even if someone else becomes host.',
        'This room runs on Cloudflare. You can close your laptop after passing host. Friends can keep playing. Rooms expire after seven days without activity.')
    key = hashlib.sha256(doc.encode()).hexdigest()[:16]
    notes.write_text(replace(doc,config['revision'],key))
    config['revision']=key
    (site/'notes.json').write_text(json.dumps(config))
    # Only the site directory is public. Match data, credentials, and testing tools never enter it.
    shutil.copy2(root/'headers',site/'_headers')
    for f in site.rglob('*'):
        assert not f.is_symlink()
        if f.is_file():
            assert f.name == '_headers' or f.suffix in ['.html','.css','.js','.woff','.woff2','.svg','.webp','.json','.txt','.png'],f.name
            assert b'trycloudflare.com' not in f.read_bytes()
    print('Verified deployment assets for', config['version'], key)
if __name__=='__main__': build()
