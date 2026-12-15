import { copyFileSync, readdirSync } from 'node:fs'
// The online client and the browser-only Sandbox are built from the same revision.
copyFileSync('portable/index.html', 'dist/sandbox.html')
for (const file of readdirSync('portable/assets')) copyFileSync('portable/assets/' + file, 'dist/assets/' + file)
