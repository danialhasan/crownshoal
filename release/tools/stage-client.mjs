#!/usr/bin/env node
// Run from a separately built and tested checkout. Only loopback-bound hosts support this handoff.
import { readFile, readdir, lstat, mkdir, copyFile, writeFile, rename, rm, realpath } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
const args = process.argv.slice(2)
const targetArg = args[0]
if (!targetArg || !args.includes('--loopback') || args.some((x, i) => i > 0 && !['--loopback', '--rollback'].includes(x) && args[i - 1] !== '--rollback')) {
  console.error('Usage: node tools/stage-client.mjs SERVER_FOLDER --loopback [--rollback RELEASE_ID]')
  process.exit(1)
}
const sha = body => createHash('sha256').update(body).digest('hex')
const numeric = /^\d+\.\d+\.\d+$/
const target = await realpath(resolve(targetArg))
const source = await realpath(process.cwd())
const privateDir = join(target, '.client-releases')
const server = sha(await readFile(join(target, 'build/server.mjs')))
if (server !== sha(await readFile(join(source, 'build/server.mjs')))) throw Error('Server bundles differ; client-only handoff refused.')
await mkdir(privateDir, { recursive: true, mode: 0o700 })
const rollback = args.includes('--rollback') ? args[args.indexOf('--rollback') + 1] : undefined
if (args.includes('--rollback') && (!rollback || rollback.startsWith('--'))) throw Error('Rollback requires a release identifier')
const id = rollback || randomUUID()
if (!/^[a-f0-9-]{36}$/.test(id)) throw Error('Invalid rollback release identifier')
let version
if (rollback) {
  const manifest = JSON.parse(await readFile(join(privateDir, id, 'manifest.json'), 'utf8'))
  if (manifest.server !== server || !numeric.test(manifest.version)) throw Error('Rollback requires a different server or has an invalid version')
  version = manifest.version
} else {
  const temporary = join(privateDir, '.staging-' + id)
  try {
    await mkdir(join(temporary, 'dist'), { recursive: true, mode: 0o700 })
    const files = {}
    for (const path of await readdir(join(source, 'dist'), { recursive: true })) {
      const input = join(source, 'dist', path), output = join(temporary, 'dist', path)
      const stat = await lstat(input)
      if (stat.isSymbolicLink()) throw Error('Symbolic links are not supported in client releases')
      if (stat.isDirectory()) { await mkdir(output, { recursive: true }); continue }
      if (!stat.isFile()) throw Error('Unsupported client release file')
      await mkdir(resolve(output, '..'), { recursive: true })
      await copyFile(input, output)
      files[path.replaceAll('\\', '/')] = sha(await readFile(output))
    }
    version = (await readFile(join(temporary, 'dist/index.html'), 'utf8')).match(/game version (\d+\.\d+\.\d+)/)?.[1]
    if (!version) throw Error('Missing numeric client version')
    await writeFile(join(temporary, 'manifest.json'), JSON.stringify({ server, version, files }), { mode: 0o600 })
    // The release directory becomes visible only when every copied byte has an integrity entry.
    await rename(temporary, join(privateDir, id))
  } catch (error) { await rm(temporary, { recursive: true, force: true }); throw error }
}
if (server !== sha(await readFile(join(target, 'build/server.mjs')))) throw Error('Target server changed while staging')
const pending = join(privateDir, '.pointer-' + randomUUID())
await writeFile(pending, JSON.stringify({ id, request: randomUUID() }) + '\n', { mode: 0o600 })
await rename(pending, join(privateDir, 'current.json'))
console.log(`Staged client ${version}; release ${id}. Verify X-Crownshoal-Version on the loopback server before announcing activation.`)
