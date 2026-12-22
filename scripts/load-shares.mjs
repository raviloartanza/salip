// The load of NFR-05 against a local production build: `npm run build`, then
// `node scripts/load-shares.mjs`. It opens the shares and the streams, settles rounds, and prints the
// memory of the server process and the delay from an update to its viewers. SHARES, VIEWERS, SECONDS,
// EVERY (seconds between two changes of one share), and PORT take other values from the environment.
import { spawn } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import http from 'node:http'
import { setTimeout as sleep } from 'node:timers/promises'
import { idOf } from '../src/relay/id.ts'

const setting = (name, fallback) => Number(process.env[name] ?? fallback)
const SHARES = setting('SHARES', 500)
const VIEWERS = setting('VIEWERS', 2000)
const SECONDS = setting('SECONDS', 180)
const EVERY = setting('EVERY', 30)
const PORT = setting('PORT', 3211)
/** As the operator's browser repeats its snapshot. */
const HEARTBEAT = 60
const MEMORY_LIMIT_MB = 600

const server = spawn(process.execPath, ['scripts/serve-build.mjs'], {
  cwd: new URL('..', import.meta.url),
  env: { ...process.env, PORT: String(PORT) },
  stdio: ['ignore', 'pipe', 'inherit'],
})
process.on('exit', () => server.kill())
await new Promise((resolve, reject) => {
  server.once('exit', () => reject(new Error('The server did not start. Is the port free?')))
  server.stdout.on('data', (chunk) => {
    process.stdout.write(chunk)
    if (String(chunk).includes('Ready')) resolve()
  })
})

async function memory() {
  const status = await readFile(`/proc/${server.pid}/status`, 'utf8')
  const mb = (pattern) => Math.round(Number(pattern.exec(status)[1]) / 1024)
  return { now: mb(/VmRSS:\s+(\d+)/), peak: mb(/VmHWM:\s+(\d+)/) }
}

/** 16 players with the longest names, as large a snapshot as a match of ordinary letters makes. */
const snapshot = (share, seq) =>
  JSON.stringify({
    version: 1,
    name: `${share} #${seq}`,
    winRule: 'highest',
    status: 'live',
    round: { last: 1 + (seq % 100), count: 100 },
    standings: Array.from({ length: 16 }, (_, i) => ({
      id: randomBytes(8).toString('hex'),
      name: `Player number ${i + 1}`.padEnd(24, '.'),
      total: 1000 * (16 - i) + seq,
      rank: i + 1,
      change: 25,
    })),
  })

const shares = Array.from({ length: SHARES }, (_, n) => {
  const key = randomBytes(32)
  return {
    n,
    key: key.toString('hex'),
    path: `/api/shares/${idOf(createHash('sha256').update(key).digest())}`,
    // An address of its own: the limits count by address.
    visitor: `10.${n >> 16}.${(n >> 8) & 255}.${n & 255}`,
    viewers: 0,
    seq: 0,
    body: snapshot(n, 0),
    sentAt: [],
  }
})

const where = { host: '127.0.0.1', port: PORT }
const agent = new http.Agent({ keepAlive: true, maxSockets: 100 })
const failures = new Map()
const fail = (what) => failures.set(what, (failures.get(what) ?? 0) + 1)

const put = (share) =>
  new Promise((resolve) => {
    const headers = { Authorization: `Bearer ${share.key}`, 'CF-Connecting-IP': share.visitor }
    const request = http.request(
      { ...where, method: 'PUT', path: share.path, headers, agent },
      (response) => {
        if (response.statusCode >= 300) fail(`PUT ${response.statusCode}`)
        response.resume().on('end', resolve)
      },
    )
    request.on('error', (error) => resolve(fail(`PUT ${error.code}`)))
    request.end(share.body)
  })

/** A settle: a new snapshot, and the moment it left. */
function settle(share) {
  share.body = snapshot(share.n, ++share.seq)
  share.sentAt[share.seq] = performance.now()
  share.expected = (share.expected ?? 0) + share.viewers
  return put(share)
}

const delays = []
let closing = false

/** One viewer, resolved when it has the current snapshot. */
const watch = (share) =>
  new Promise((resolve) => {
    const headers = { 'CF-Connecting-IP': share.visitor }
    http.get({ ...where, path: share.path, headers, agent: false }, (response) => {
      if (response.statusCode !== 200) return resolve(fail(`GET ${response.statusCode}`))
      let text = ''
      response.setEncoding('utf8')
      response.on('data', (chunk) => {
        const events = (text + chunk).split('\n\n')
        text = events.pop()
        for (const event of events) {
          if (event.startsWith(':')) continue
          const seq = /^event: snapshot\ndata: \{"version":1,"name":"\d+ #(\d+)"/.exec(event)?.[1]
          if (seq === undefined) fail(event.split('\n')[0])
          else if (Number(seq) === 0) {
            share.viewers++
            resolve()
          } else delays.push(performance.now() - share.sentAt[seq])
        }
      })
      response.on('close', () => closing || fail('stream dropped'))
    }).on('error', (error) => resolve(fail(`GET ${error.code}`)))
  })

async function inBatches(items, action) {
  for (let at = 0; at < items.length; at += 100) {
    await Promise.all(items.slice(at, at + 100).map(action))
  }
}

/** Calls `action` for one share after the other, so that each has its turn every `seconds`. */
async function everyShare(seconds, action) {
  const start = performance.now()
  const step = (seconds * 1000) / SHARES
  const pending = []
  for (let turn = 0; turn * step < SECONDS * 1000; turn++) {
    await sleep(Math.max(0, start + turn * step - performance.now()))
    pending.push(action(shares[turn % SHARES]))
  }
  await Promise.all(pending)
}

const idle = await memory()
await inBatches(shares, put)
const withShares = await memory()
await inBatches(
  Array.from({ length: VIEWERS }, (_, i) => shares[i % SHARES]),
  watch,
)
const withStreams = await memory()
const open = shares.reduce((sum, share) => sum + share.viewers, 0)
console.log(`${SHARES} shares and ${open} streams are open. Settling for ${SECONDS} s.`)

const samples = []
const sampler = setInterval(async () => samples.push((await memory()).now), 1000)
await Promise.all([everyShare(EVERY, settle), everyShare(HEARTBEAT, put)])
await sleep(2000)
clearInterval(sampler)
const end = await memory()
closing = true

delays.sort((a, b) => a - b)
const percentile = (p) => Math.round(delays[Math.ceil(delays.length * p) - 1] ?? NaN)
const sent = shares.reduce((sum, share) => sum + share.seq, 0)
const expected = shares.reduce((sum, share) => sum + (share.expected ?? 0), 0)

console.log(`
Memory of the server process (MB), NFR-05: below ${MEMORY_LIMIT_MB}
  idle ${idle.now}, with the shares ${withShares.now}, with the streams ${withStreams.now}
  while settling ${Math.max(...samples)} at most, at the end ${end.now}, peak ${end.peak}
Delay from an update to a viewer (ms), NFR-02: 1000 at the 95th percentile at staging
  median ${percentile(0.5)}, p95 ${percentile(0.95)}, p99 ${percentile(0.99)}, max ${percentile(1)}
  ${sent} settles, ${delays.length} of ${expected} deliveries
Failures: ${[...failures].map(([what, times]) => `${what} x${times}`).join(', ') || 'none'}`)

process.exit(end.peak < MEMORY_LIMIT_MB && delays.length === expected && !failures.size ? 0 : 1)
