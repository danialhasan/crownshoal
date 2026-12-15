import { createHash } from 'node:crypto'
import { cpSync, readFileSync, readdirSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
const dir = 'installable'
rmSync(dir, { recursive: true, force: true })
cpSync('portable', dir, { recursive: true })
cpSync('tools/icons', dir + '/icons', { recursive: true })
const manifest = {
  name: 'Crownshoal',
  short_name: 'Crownshoal',
  id: './index.html',
  description: 'Build an island kingdom, explore the sea and race for eight lights.',
  start_url: './index.html',
  scope: './',
  display: 'standalone',
  lang: 'en',
  background_color: '#075792',
  theme_color: '#092649',
  categories: ['games', 'entertainment'],
  icons: [192, 512].map((n) => ({
    src: './icons/icon-' + n + '.png',
    sizes: n + 'x' + n,
    type: 'image/png',
    purpose: 'any',
  })),
}
writeFileSync(dir + '/manifest.webmanifest', JSON.stringify(manifest, null, 2))
const html = readFileSync(dir + '/index.html', 'utf8').replace(
  '</head>',
  `<link rel="manifest" href="./manifest.webmanifest">
 <link rel="apple-touch-icon" href="./icons/icon-180.png">
 <meta name="mobile-web-app-capable" content="yes">
 <script defer src="./install.js"></script></head>`,
)
writeFileSync(dir + '/index.html', html)
writeFileSync(
  dir + '/install.js',
  `if('serviceWorker' in navigator){
  navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'})
    .catch(()=>console.warn('Offline installation is unavailable in this browser.'))
}`,
)
const files = readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile())
  .map((f) =>
    join(f.parentPath, f.name)
      .slice(dir.length + 1)
      .replaceAll('\\', '/'),
  )
  .sort()
const version = createHash('sha256')
for (const path of files) version.update(path).update(readFileSync(join(dir, path)))
const template = readFileSync('tools/sw-template.js', 'utf8')
const id = version.update(template).digest('hex').slice(0, 16)
writeFileSync(
  dir + '/sw.js',
  template.replace('##HASH##', id).replace(/['"]##ASSETS##['"]/, JSON.stringify(files)),
)
