import { build, preview } from 'vite'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

export async function serveFixtures(port = 0, directory = 'fixtures') {
  const dir = mkdtempSync(join(tmpdir(), 'pick-place-browser-'))
  const entry =
    process.env.PICK_PLACE_INSTALLED && resolve(process.env.PICK_PLACE_INSTALLED, 'dist/index.js')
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
              },
              buildEnd(error) {
                if (!error && !loaded)
                  throw new Error('The fixture build did not include the installed release')
              },
            },
          ],
        }
      : {}),
    root: resolve(directory),
    configFile: resolve(directory, 'vite.config.ts'),
    logLevel: 'warn',
    build: { outDir: dir, emptyOutDir: true, minify: false },
    preview: { host: '127.0.0.1', port, strictPort: true },
  }
  const clean = () => rmSync(dir, { recursive: true, force: true })
  try {
    await build(config)
    if (loaded) console.log('Fixture build includes the installed release')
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
