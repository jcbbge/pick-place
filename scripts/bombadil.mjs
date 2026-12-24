import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { parseArgs } from 'node:util'
import { serveFixtures } from './fixture-server.mjs'
import { fixtureNames } from '../fixtures/cases.mjs'

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    time: { type: 'string', default: '60s' },
    keep: { type: 'boolean' },
    proof: { type: 'boolean' },
    reproduce: { type: 'string' },
    port: { type: 'string' },
    out: { type: 'string' },
    screenshots: { type: 'boolean' },
  },
})
const names = positionals.length ? positionals : fixtureNames
if (names.some((name) => !fixtureNames.includes(name)))
  throw new Error('Choose from ' + fixtureNames.join(', '))
if (values.reproduce && names.length !== 1) throw new Error('Name one fixture for replay')
const out = resolve(
  values.out ?? 'bombadil-results/' + new Date().toISOString().replaceAll(':', '-')
)
if (existsSync(out)) throw new Error('Refusing to overwrite ' + out)
mkdirSync(out, { recursive: true })
const exe = resolve('node_modules/.bin/bombadil')
let active
let stopped = false
const results = []
for (const signal of ['SIGINT', 'SIGTERM'])
  process.once(signal, () => {
    stopped = true
    if (active?.pid) {
      try {
        process.kill(-active.pid, signal)
      } catch {}
    }
  })

async function summarize(file, fixture) {
  const stats = {
    states: 0,
    mounted: 0,
    picking: 0,
    multi: 0,
    pending: 0,
    moved: 0,
    violations: 0,
    actions: {},
    results: {},
    activity: {},
  }
  active = spawn(exe, ['trace', '--json', file], {
    detached: true,
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  const exit = once(active, 'exit')
  let previous
  for await (const line of createInterface({ input: active.stdout })) {
    const { metadata, error } = JSON.parse(line)
    if (!metadata) {
      if (error?.kind !== 'time_limit')
        stats.traceError = error?.message ?? 'Unexpected trace record'
      continue
    }
    stats.states++
    stats.violations += metadata.violations.length
    if (metadata.action) {
      const key =
        typeof metadata.action === 'string' ? metadata.action : Object.keys(metadata.action)[0]
      stats.actions[key] = (stats.actions[key] ?? 0) + 1
    }
    const targets = metadata.snapshots.find((row) => row.name === 'targets')?.value
    const lists = targets?.stats
    if (!lists?.length) continue
    if (targets.fixture !== fixture) stats.traceError = 'Exploration left ' + fixture
    stats.activity = targets.activity
    stats.saves = targets.saves
    stats.mounted++
    for (const [i, [state, dest, selected, result]] of lists.entries()) {
      if (state === 'picking') {
        stats.picking++
        if (JSON.parse(selected).length > 1) stats.multi++
        if (previous?.[i]?.[0] === state && previous[i][1] !== dest) stats.moved++
      }
      if (state === 'pending') stats.pending++
      if (result && previous?.[i]?.[3] !== result)
        stats.results[result] = (stats.results[result] ?? 0) + 1
    }
    previous = lists
  }
  const [code] = await exit
  active = undefined
  if (code || !stats.states) stats.traceError ??= 'Could not read trace ' + file
  return stats
}

async function explore(name, port) {
  const trace = join(out, name + '.bin')
  const url = 'http://127.0.0.1:' + port + '/?fixture=' + name + '&explore'
  const args = ['browser', 'test', '--headless', '--output-path', trace]
  if (!values.screenshots) args.push('--no-screenshots')
  if (values.reproduce) args.push('--reproduce', resolve(values.reproduce))
  else args.push('--exit-on-violation', '--time-limit', values.time)
  args.push(url, 'bombadil/specification.ts')
  console.log('Exploring', url, values.reproduce ?? values.time)
  active = spawn(exe, args, { detached: true, stdio: ['ignore', 'pipe', 'pipe'] })
  let tail = ''
  const append = (chunk) => {
    tail = (tail + chunk).slice(-6000)
  }
  active.stdout.on('data', append)
  active.stderr.on('data', append)
  const [code] = await once(active, 'close')
  active = undefined
  if (stopped) throw new Error('Interrupted')
  if (!existsSync(trace)) throw new Error(tail || 'No browser trace')
  const stats = await summarize(trace, name)
  const gaps = []
  if (stats.traceError) gaps.push(stats.traceError)
  if (!stats.mounted || !stats.picking) gaps.push('no picks')
  if (values.proof) {
    if (!stats.activity.animatedFrames) gaps.push('no in-flight 160ms transitions')
    if (!stats.activity.cancel) gaps.push('no cancellation')
    if (name === 'two-lists' && !stats.activity.short) gaps.push('no short wheel')
    if (name === 'bounded-in-page' && (!stats.activity.overflow || !stats.activity.outer))
      gaps.push('missing inner or outer wheel')
    if (name === 'async-chaos' && !stats.activity.interruption)
      gaps.push('no external change while picking')
    if (!stats.moved) gaps.push('no destination changes')
    for (const k of ['Click', 'PressKey', 'Scroll', 'Custom', 'SetViewport']) {
      if (!stats.actions[k]) gaps.push('missing ' + k)
    }
    if (name === 'multi-select' && !stats.multi) gaps.push('no multi-picks')
    if (name === 'async-chaos' && (!stats.pending || !stats.results.rejected))
      gaps.push('missing pending or rejection')
    if (!stats.saves?.placed) gaps.push('no placements')
    if (!stats.activity.body) gaps.push('no body clicks')
    if (!stats.activity.banner) gaps.push('no layout shifts')
  }
  const ok = code === 0 && !stats.violations && !gaps.length
  const result = {
    name,
    port,
    time: values.time,
    code,
    archiveSha256: process.env.PICK_PLACE_ARCHIVE_SHA256,
    solidPeer: process.env.PICK_PLACE_SOLID_PEER,
    ...stats,
    gaps,
    ok,
  }
  results.push(result)
  console.log(JSON.stringify(result))
  writeFileSync(join(out, 'results.json'), JSON.stringify(results, null, 2) + '\n')
  if (!ok) {
    console.error(tail)
    const command = result.solidPeer
      ? 'SOLID_PEER=' + result.solidPeer + ' bun run consumer:check --bombadil'
      : 'bun run bombadil'
    console.error(
      'Replay with ' +
        command +
        ' --port ' +
        port +
        ' --reproduce ' +
        JSON.stringify(values.reproduce ?? trace) +
        ' ' +
        name
    )
    process.exitCode = 1
  } else if (!values.keep) rmSync(trace)
  return ok
}

let server
try {
  server = await serveFixtures(Number(values.port ?? 0))
  const { port } = server
  for (const name of names) {
    if (stopped) break
    await explore(name, port)
  }
  console.log('Results in', out)
} finally {
  await server?.close()
  if (stopped) process.exitCode = 130
}
