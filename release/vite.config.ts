import { defineConfig } from 'vite'
import { resolve } from 'node:path'
import { readFileSync } from 'node:fs'
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string
}
if (!/^\d+\.\d+\.\d+$/.test(version)) throw Error('Expected a numeric game version')
export default defineConfig(({ mode }) => ({
  base: mode === 'portable' ? './' : '/',
  plugins: [
    {
      name: 'crownshoal-build-version',
      transformIndexHtml(html) {
        return html.replaceAll('__VERSION__', version)
      },
    },
  ],
  build:
    mode === 'portable'
      ? {
          outDir: 'portable',
          modulePreload: false,
          rolldownOptions: { input: resolve('index.html'), output: { codeSplitting: false } },
        }
      : { rolldownOptions: { input: { main: resolve('index.html'), classic: resolve('classic.html') } } },
}))
