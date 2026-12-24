import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve, sep } from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'

const read = (file) => JSON.parse(readFileSync(file, 'utf8'))
const manifest = read('package.json')
const name = manifest.name
const peer = process.env.SOLID_PEER ?? manifest.devDependencies['solid-js']
const root = realpathSync('.')
const dir = realpathSync(mkdtempSync(join(tmpdir(), 'pick-place-consumer-')))
const run = (cmd, args, cwd = dir) => execFileSync(cmd, args, { cwd, stdio: 'inherit' })
const write = (file, contents) => writeFileSync(join(dir, file), contents)
const runtimes = ['solid-js', '@solidjs/signals', '@solidjs/web']

function verifyInstallation() {
  const folder = join(dir, 'node_modules', name)
  assert(!lstatSync(folder).isSymbolicLink())
  const installed = read(join(folder, 'package.json'))
  assert.equal(installed.name, name)
  assert.equal(installed.version, manifest.version)
  assert(!existsSync(join(folder, 'src')))
  for (const path of ['index.js', 'index.d.ts', 'list.jsx', 'list.d.ts', 'styles.css'])
    assert(existsSync(join(folder, 'dist', path)), path)
  const files = readdirSync(join(dir, 'node_modules'), { recursive: true, withFileTypes: true })
  for (const file of files) {
    if (!file.isSymbolicLink()) continue
    assert(
      !realpathSync(join(file.parentPath, file.name)).startsWith(root + sep),
      'link back into checkout'
    )
  }
  for (const runtime of runtimes) {
    const found = files.filter(
      (file) => file.name === 'package.json' && file.parentPath.endsWith('/node_modules/' + runtime)
    )
    assert.equal(found.length, 1, runtime)
    assert.equal(read(join(found[0].parentPath, found[0].name)).version, peer)
  }
  console.log('One installed runtime for each Solid peer at', peer)
}

try {
  assert(!dir.startsWith(root + sep))
  const archive = join(dir, 'subject.tgz')
  if (process.env.ARCHIVE) cpSync(resolve(process.env.ARCHIVE), archive)
  else {
    run('bun', ['run', 'build'], root)
    run('bun', ['pm', 'pack', '--filename', archive], root)
  }
  const sha256 = createHash('sha256').update(readFileSync(archive)).digest('hex')
  console.log(name + '@' + manifest.version, 'SHA-256', sha256)
  const files = execFileSync('tar', ['-tzf', archive], { encoding: 'utf8' }).trim().split('\n')
  for (const file of files)
    assert(/^package\/(package\.json|README\.md|LICENSE|dist\/[\w.-]+)$/.test(file), file)
  const deps = Object.fromEntries(runtimes.map((runtime) => [runtime, peer]))
  const dev = Object.fromEntries(
    ['typescript', 'vite', '@solidjs/vite-plugin'].map((id) => [id, manifest.devDependencies[id]])
  )
  const consumer = {
    name: 'isolated-check',
    private: true,
    type: 'module',
    dependencies: { [name]: 'file:./subject.tgz', ...deps },
    devDependencies: dev,
  }
  write('package.json', JSON.stringify(consumer, null, 2))
  run('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund'])
  verifyInstallation()
  write(
    'index.html',
    '<!doctype html><title>Consumer</title><link rel="icon" href="data:,"><div id="root"></div><script type="module" src="/client.tsx"></script>'
  )
  write(
    'tsconfig.json',
    JSON.stringify({
      compilerOptions: {
        target: 'ES2022',
        module: 'ESNext',
        moduleResolution: 'Bundler',
        strict: true,
        skipLibCheck: true,
        noEmit: true,
        jsx: 'preserve',
        jsxImportSource: '@solidjs/web',
        types: [],
      },
      include: ['view.tsx', 'client.tsx', 'server.tsx'],
    })
  )
  write(
    'vite.config.mjs',
    `import solid from '@solidjs/vite-plugin'
    export default ({ isSsrBuild })=>({ plugins:[solid({ssr:!!isSsrBuild})], resolve:{dedupe:${JSON.stringify(runtimes)}} })`
  )
  write(
    'view.tsx',
    `import { createSignal } from 'solid-js'
    import { PickPlaceList, GroupedPickPlaceList } from '${name}/list'
    import { createPickPlace, type GroupedEntry } from '${name}'
    export function View() {
      const [items,set] = createSignal(['Alpha','Beta'])
      const entries: GroupedEntry<string>[] = [
        {kind:'group', id:'Section', parentGroupId:null},
        {kind:'item', id:'Gamma', groupId:'Section'}
      ]
      const controller = createPickPlace({items,getKey:x=>x,onReorder:()=>{}})
      return <main data-status={controller.status()}>
        <PickPlaceList items={items()} getKey={x=>x} onReorder={op=>{ set(op.items) }}>
          {row=><b>{row()}</b>}
        </PickPlaceList>
        <GroupedPickPlaceList entries={entries} maxDepth={1} onReorder={()=>{}}>
          {row=><i>{row().id}</i>}
        </GroupedPickPlaceList>
      </main>
    }`
  )
  write(
    'client.tsx',
    `import {render} from '@solidjs/web'
    import {View} from './view'
    import '${name}/styles.css'
    render(()=><View />,document.getElementById('root')!)`
  )
  write(
    'server.tsx',
    `import {renderToString} from '@solidjs/web'
    import {View} from './view'
    export const html = renderToString(()=><View />)`
  )
  const tool = (cmd, args) => run(join(dir, 'node_modules/.bin', cmd), args)
  tool('tsc', ['--noEmit'])
  tool('vite', ['build', '--logLevel', 'warn'])
  write(
    'node-check.mjs',
    `import assert from 'node:assert/strict'
    import {createRoot} from 'solid-js'
    import {createPickPlace,createGroupedPickPlace} from '${name}'
    assert.equal(typeof window,'undefined')
    assert.equal(typeof document,'undefined')
    assert.match(import.meta.resolve('solid-js'), /server\\.js$/)
    createRoot(dispose=>{
      const flat=createPickPlace({items:()=>['a','b'],getKey:x=>x,onReorder:()=>{}})
      const groups=createGroupedPickPlace({entries:()=>[{kind:'group',id:'g',parentGroupId:null}],onReorder:()=>{}})
      assert.equal(flat.status(),'idle')
      assert.deepEqual(flat.previewKeys(),['a','b'])
      assert.deepEqual(groups.previewKeys(),['g'])
      dispose()
    })
    await assert.rejects(import('${name}/list'),{code:'ERR_PACKAGE_PATH_NOT_EXPORTED'})`
  )
  run('node', ['node-check.mjs'])
  tool('vite', ['build', '--ssr', 'server.tsx', '--outDir', 'dist-ssr', '--logLevel', 'warn'])
  const { html } = await import(pathToFileURL(join(dir, 'dist-ssr/server.js')).href)
  for (const text of [
    'Alpha',
    'Beta',
    'Gamma',
    'Section',
    'data-pick-place-handle',
    'aria-pressed="false"',
  ])
    assert(html.includes(text), text)
  console.log('Client build, bare Node and server-rendered flat and grouped lists passed')
  if (process.argv.includes('--browser')) {
    const { checkBrowser } = await import('./browser-check.mjs')
    await checkBrowser(dir)
  }
  const explore = process.argv.indexOf('--bombadil')
  if (explore > 0) {
    cpSync('fixtures', join(dir, 'fixtures'), {
      recursive: true,
      filter: (file) => !/(?:^|\/)(node_modules|dist|\.vite)$/.test(file),
    })
    cpSync('bombadil/audit.ts', join(dir, 'bombadil/audit.ts'))
    const script = new URL('./bombadil.mjs', import.meta.url)
    execFileSync(
      process.execPath,
      [fileURLToPath(script), '--proof', ...process.argv.slice(explore + 1)],
      {
        cwd: fileURLToPath(new URL('../', script)),
        stdio: 'inherit',
        env: {
          ...process.env,
          PICK_PLACE_CONSUMER: dir,
          PICK_PLACE_INSTALLED: join(dir, 'node_modules', name),
          PICK_PLACE_ARCHIVE_SHA256: sha256,
          PICK_PLACE_SOLID_PEER: peer,
        },
      }
    )
  }
} finally {
  rmSync(dir, { recursive: true, force: true })
  assert(!existsSync(dir))
}
