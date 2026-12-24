import { build, preview } from 'vite'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

export async function serveFixtures(port = 0, directory = 'fixtures') {
  const dir = mkdtempSync(join(tmpdir(), 'pick-place-browser-'))
  const entry =
    process.env.PICK_PLACE_INSTALLED && resolve(process.env.PICK_PLACE_INSTALLED, 'dist/index.js')
  const consumer = entry && directory === 'fixtures' && process.env.PICK_PLACE_CONSUMER
  const peers = new Set()
  let loaded = false
  const config = {
    ...(entry && directory === 'fixtures'
      ? {
          resolve: { alias: [{ find: '../src/index.js', replacement: entry }] },
          plugins: [
            {
              name: 'check-installed-pick-place',
              transform(_code, id) {
                if (id === entry) loaded = true
                const peer = id.match(/\/node_modules\/(solid-js|@solidjs\/(?:signals|web))\//)?.[1]
                if (consumer && peer) {
                  if (!id.startsWith(join(consumer, 'node_modules', peer) + '/'))
                    throw new Error('Unexpected Solid peer outside consumer: ' + id)
                  peers.add(peer)
                }
              },
              buildEnd(error) {
                if (error) return
                if (!loaded)
                  throw new Error('The fixture build did not include the installed release')
                if (consumer && peers.size !== 3)
                  throw new Error('Missing Solid runtime in the consumer fixture build')
              },
            },
          ],
        }
      : {}),
    root: consumer ? join(consumer, directory) : resolve(directory),
    configFile: resolve(directory, 'vite.config.ts'),
    logLevel: 'warn',
    build: { outDir: dir, emptyOutDir: true, minify: false },
    preview: { host: '127.0.0.1', port, strictPort: true },
  }
  const clean = () => rmSync(dir, { recursive: true, force: true })
  try {
    await build(config)
    if (loaded)
      console.log(
        'Fixture build includes the installed release and',
        peers.size,
        'consumer runtimes'
      )
    const server = await preview(config)
    const bound = server.httpServer.address().port
    return {
      port: bound,
      base: 'http://127.0.0.1:' + bound,
      async close() {
        try {
          await server.close()
        } finally {
          clean()
        }
      },
    }
  } catch (e) {
    clean()
    throw e
  }
}
