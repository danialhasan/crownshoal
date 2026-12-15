"""Build a portable, source-only Cloudflare release with no state or credentials."""
from build import root, release, files, folders
from zipfile import ZipFile, ZIP_DEFLATED
import os,re
def package():
    sources={name:root/name for name in ('README.md','.gitignore','index.ts','paths.ts','room.ts','feedback.ts','package.json','package-lock.json','tsconfig.json','headers','wrangler.jsonc','build.py','package_source.py','tests/chatter.mjs','tests/eras.mjs','tests/eras-browser.mjs','tests/route-confirmation.mjs','tests/siege.mjs','tests/towns.mjs','tests/guests.mjs','tests/towns-browser.mjs','tests/guests-browser.mjs','tests/rivals.mjs','tests/rival-study.mjs','tests/run-rivals.py','tests/rivals-browser.mjs','tests/rivals-room.py','tests/runtime.py','tests/clock.py','tests/resume.py','tests/site.py','tests/webcheck.mjs','tests/pages.mjs','tests/performance.mjs','tests/picking.mjs','tests/shared-play.mjs','tests/roster.mjs','tests/roster-room.py','tests/units.mjs','tests/unitRules.mjs','tests/unitBoard.ts','tests/unitFixture.mjs','tests/doctrine.mjs','tests/looks-browser.mjs','tests/onboarding.mjs','tests/city-defense.mjs','tests/defense-browser.mjs','tests/divisions-browser.mjs','tests/divisions.mjs','tests/standing.mts','tests/routes.mts','tests/routeFixture.mts','tests/route-room.mts','tests/route-browser.mjs','tests/division-room.py','tests/friend-ui.mjs','tests/feedback-ui.mjs','tests/feedback.py','tests/expiry.py','tests/feedback-browser.mjs')}
    for name in (
        'LICENSE', 'CREDITS.md', 'CONTRIBUTING.md', 'HOSTING.md', 'tools/wiki.mjs',
        'wiki/Home.md', 'wiki/Orders.md', 'wiki/Units.md', 'wiki/Research.md',
        'wiki/Visibility.md', 'wiki/Supply.md', 'wiki/Multiplayer.md',
        'wiki/Getting-Started.md', 'wiki/Cities.md', 'wiki/images/route.png',
        'wiki/images/doctrines.png',
    ):
        sources[name] = root / name
    for name in files+folders:
        item=release/name
        for f in (item.rglob('*') if item.is_dir() else [item]):
            path=f.relative_to(release)
            assert not f.is_symlink()
            if f.is_dir() or f.name=='.DS_Store':continue
            assert all(not s.startswith('.') and s not in {'node_modules','rooms','proof'} for s in path.parts)
            assert f.suffix in {'.ts','.js','.mjs','.cjs','.css','.html','.json','.webp','.svg','.png','.py','.woff2','.txt'}
            sources['release/'+path.as_posix()]=f
    target=root/'Crownshoal-Cloudflare.zip'
    tmp=target.with_suffix('.tmp')
    with ZipFile(tmp,'w',compression=ZIP_DEFLATED,compresslevel=9) as z:
        for name,f in sorted(sources.items()):
            assert f.is_file() and not f.is_symlink()
            raw=f.read_bytes()
            assert not re.search(rb'/[U]sers/[^/\s|]+/|BEGIN (?:RSA |EC )?PRIVATE KEY|[a-zA-Z0-9-]+[.]trycloudflare[.]com|\.workers\.dev/#|cloudflare_api_token\s*=',raw,re.I), name
            z.writestr('Crownshoal-Cloudflare/'+name,raw)
    with ZipFile(tmp) as z:assert z.testzip() is None
    os.replace(tmp,target)
    print('Verified',len(sources),'Cloudflare source files')
if __name__=='__main__': package()
