import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs'
import { extname, join, resolve } from 'node:path'
const root = resolve('portable')
const mime = {
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
}
function url(path) {
  const type = mime[extname(path)]
  if (!type) throw Error('Unexpected file type ' + path)
  return 'data:' + type + ';base64,' + readFileSync(path).toString('base64')
}
const files = readdirSync(join(root, 'assets'))
const get = (ext) => {
  const list = files.filter((f) => f.endsWith(ext))
  if (list.length !== 1) throw Error('Expected exactly one ' + ext + ' asset')
  return readFileSync(join(root, 'assets', list[0]), 'utf8')
}
const css = get('.css').replace(
  /url\(([^)]+)\)/g,
  (_, path) => 'url(' + url(resolve(root, 'assets', path)) + ')',
)
const js = get('.js').replaceAll(/<\/script/gi, '<\\/script')
const notices = readdirSync(join(root, 'licenses'))
  .map((f) => readFileSync(join(root, 'licenses', f), 'utf8'))
  .join('\n')
  .replaceAll('-->', '-- >')
const html = readFileSync(join(root, 'index.html'), 'utf8')
  .replace(/<link rel="preload"[^>]+>/, '')
  .replace('./crown.svg', url(join(root, 'crown.svg')))
  .replace(/<link rel="stylesheet"[^>]+>/, () => '<style>' + css + '</style>')
  .replace(/<script type="module"[^>]*><\/script>/, () => '<script type="module">' + js + '</script>')
  .replace('</html>', () => '<!--\n' + notices + '\n-->\n</html>')
if (
  !html.includes('data:image/webp') ||
  !html.includes('data:font/woff2') ||
  !html.includes(js) ||
  html.includes('src="./assets/')
)
  throw Error('Standalone game did not bundle correctly')
mkdirSync('standalone', { recursive: true })
writeFileSync('standalone/Crownshoal.html', html)
