import { readFile, readdir, lstat, mkdir, writeFile, rename } from 'node:fs/promises'
import { join, extname, posix } from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import { promisify } from 'node:util'
import { gzip, brotliCompress, constants } from 'node:zlib'

const zip = promisify(gzip), brotli = promisify(brotliCompress)
const sha = (body: Buffer) => createHash('sha256').update(body).digest('hex')
const mime: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.png': 'image/png', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.txt': 'text/plain',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json',
}
type Asset = { type: string; body: Buffer; br?: Buffer; gzip?: Buffer }
type Release = { version: string; assets: Map<string, Asset> }
type Manifest = { server: string; version: string; files: Record<string, string> }
const numeric = /^\d+\.\d+\.\d+$/
const identifier = /^[a-f0-9-]{36}$/
function versionOf(body: Buffer) {
  const version = body.toString().match(/game version (\d+\.\d+\.\d+)/)?.[1]
  if (!version) throw Error('Missing numeric client version')
  return version
}
async function load(folder: string, manifest?: Manifest): Promise<Release> {
  const assets = new Map<string, Asset>()
  let bytes = 0
  const files = await readdir(folder, { recursive: true })
  const contents = new Map<string, Buffer>()
  for (const path of files) {
    const stat = await lstat(join(folder, path))
    if (stat.isSymbolicLink()) throw Error('Client release contains a symbolic link')
    if (stat.isDirectory()) continue
    if (!stat.isFile() || stat.size > 32 * 1024 * 1024 || (bytes += stat.size) > 128 * 1024 * 1024)
      throw Error('Client release exceeds size limit')
    const body = await readFile(join(folder, path))
    const name = path.replaceAll('\\', '/')
    if (manifest && manifest.files[name] !== sha(body)) throw Error('Client integrity mismatch')
    contents.set(name, body)
  }
  if (manifest && Object.keys(manifest.files).length !== contents.size) throw Error('Missing client file')
  const index = contents.get('index.html')
  if (!index) throw Error('Missing client index')
  const version = versionOf(index)
  if (manifest && (!numeric.test(manifest.version) || manifest.version !== version)) throw Error('Client version mismatch')
  for (const [name, body] of contents) {
    const type = mime[extname(name)]
    if (!type) continue
    if (/\.(html|js|css)$/.test(name)) {
      const source = body.toString()
      const references = extname(name) === '.html'
        ? [...source.matchAll(/(?:src|href)=["']([^"']+)["']/g)].map(m => m[1])
        : [...source.matchAll(/["'(]((?:\.\.?\/|\/assets\/)[^"'()\s]+)["')]/g)].map(m => m[1])
      for (const ref of references) {
        if (/^(?:[a-z]+:|\/\/|#)/i.test(ref)) continue
        const clean = ref.split(/[?#]/)[0]
        if (!clean || clean === '/') continue
        const target = clean.startsWith('/') ? clean.slice(1) : posix.join(posix.dirname(name), clean)
        if (!contents.has(target)) throw Error('Missing linked client asset: ' + target)
      }
    }
    const compressible = type.startsWith('text/') || type === 'image/svg+xml'
    const packed = compressible && body.length > 1024 ? {
      br: await brotli(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } }),
      gzip: await zip(body, { level: 6 }),
    } : {}
    assets.set('/' + name, { type, body, ...packed })
  }
  return { version, assets }
}

/** Private filesystem handoff only; the HTTP server exposes no release control route. */
export async function clientAssets(root: string, host: string) {
  let current = await load(join(root, 'dist'))
  const retained = new Map(current.assets)
  const privateDir = join(root, '.client-releases')
  const serverHash = sha(await readFile(join(root, 'build/server.mjs')))
  const loopback = ['127.0.0.1', '::1', 'localhost'].includes(host)
  async function release(id: string) {
    if (!identifier.test(id)) throw Error('Invalid client release identifier')
    const directory = join(privateDir, id)
    const manifest: Manifest = JSON.parse(await readFile(join(directory, 'manifest.json'), 'utf8'))
    if (manifest.server !== serverHash || !manifest.files || typeof manifest.files !== 'object')
      throw Error('Client release requires a different server')
    return load(join(directory, 'dist'), manifest)
  }
  function install(next: Release) {
    for (const [path, asset] of next.assets) {
      if (path.startsWith('/assets/') && retained.has(path) && !retained.get(path)!.body.equals(asset.body))
        throw Error('Client release reused an immutable asset path')
    }
    for (const [path, asset] of next.assets) if (path.startsWith('/assets/')) retained.set(path, asset)
    current = next
  }
  let seen = ''
  async function refresh() {
    let marker: string
    try { marker = await readFile(join(privateDir, 'current.json'), 'utf8') }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return; throw error }
    if (seen === marker) return
    seen = marker
    const { id } = JSON.parse(marker)
    const next = await release(id)
    if (await readFile(join(privateDir, 'current.json'), 'utf8') !== marker) { seen = ''; return }
    // Save the last accepted pointer for restart recovery before exposing the new index.
    for (const [path, asset] of next.assets)
      if (path.startsWith('/assets/') && retained.has(path) && !retained.get(path)!.body.equals(asset.body))
        throw Error('Client release reused an immutable asset path')
    const pending = join(privateDir, 'accepted-' + randomUUID() + '.tmp')
    await writeFile(pending, marker, { mode: 0o600 })
    await rename(pending, join(privateDir, 'accepted.json'))
    install(next)
    console.log('Client release active: ' + next.version)
  }
  if (loopback) {
    await mkdir(privateDir, { recursive: true, mode: 0o700 })
    // Retain valid archived hashed assets across restarts, including assets from rolled-back clients.
    for (const id of await readdir(privateDir)) {
      if (!identifier.test(id)) continue
      try {
        const archived = await release(id)
        for (const [path, asset] of archived.assets)
          if (path.startsWith('/assets/') && !retained.has(path)) retained.set(path, asset)
      } catch { /* Invalid or incomplete archives cannot replace a healthy release. */ }
    }
    try { install(await release(JSON.parse(await readFile(join(privateDir, 'accepted.json'), 'utf8')).id)) }
    catch { /* The shipped dist is the initial recovery release. */ }
    const check = () => refresh().catch(() => console.error('Client release rejected; keeping the healthy client.'))
    await check()
    // Serial polling also handles atomic rename and directory replacement reliably.
    const poll = () => { const timer = setTimeout(async () => { await check(); poll() }, 1000); timer.unref() }
    poll()
  }
  return { get: (path: string) => current.assets.get(path) ?? (path.startsWith('/assets/') ? retained.get(path) : undefined),
    get version() { return current.version } }
}
