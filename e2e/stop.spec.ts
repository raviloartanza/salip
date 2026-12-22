import { type ChildProcess, spawn } from 'node:child_process'
import { once } from 'node:events'
import { type AddressInfo, connect, createServer } from 'node:net'
import { setTimeout as sleep } from 'node:timers/promises'
import { expect, test } from '@playwright/test'
import { createMatch } from '../src/match/match'
import { takeSnapshot } from '../src/match/standings'
import { newKey, shareIdOf } from '../src/share/id'

// A deploy restarts the service, and the application is down until the old process has exited
// (docs/ARCHITECTURE.md, Environments and Deployment). Each test stops a server of its own: the one
// that the other tests use stays up.

// No screen is involved.
test.skip(() => test.info().project.name !== 'laptop')

const body = JSON.stringify(takeSnapshot(createMatch(['a', 'b']), null))

async function freePort() {
  const probe = createServer().listen(0, '127.0.0.1')
  await once(probe, 'listening')
  const { port } = probe.address() as AddressInfo
  probe.close()
  return port
}

let server: ChildProcess
test.afterEach(() => void server.kill('SIGKILL'))

/** The built server with one share on it. */
async function serve() {
  const port = await freePort()
  server = spawn(process.execPath, ['.next/standalone/server.js'], {
    env: { ...process.env, PORT: String(port), HOSTNAME: '127.0.0.1' },
    stdio: 'ignore',
  })
  const exited = once(server, 'exit')
  const key = newKey()
  const path = `/api/shares/${await shareIdOf(key)}`
  const url = `http://127.0.0.1:${port}${path}`
  const headers = { Authorization: `Bearer ${key}` }
  await expect(async () => {
    expect((await fetch(url, { method: 'PUT', headers, body })).status).toBe(201)
  }).toPass()

  return {
    port,
    path,
    url,
    key,
    /** The exit code, or that the process has outlived its 2 seconds. */
    exit: () => Promise.race([exited.then(([code]) => code), sleep(2_000, 'still running')]),
  }
}

for (const [signal, code] of [
  ['SIGTERM', 143],
  ['SIGINT', 130],
] as const) {
  test(`with a viewer connected, the server exits within 2 s of ${signal}`, async () => {
    const share = await serve()
    const reader = (await fetch(share.url)).body!.getReader()
    let told = ''
    const hear = async () => {
      const { done, value } = await reader.read()
      told += new TextDecoder().decode(value)
      return !done
    }
    await hear()
    expect(told).toContain('event: snapshot')

    server.kill(signal)

    await expect(share.exit()).resolves.toBe(code)
    // The stream was cut, not finished, and it does not say that the share is over.
    await expect(async () => {
      while (await hear());
    }).rejects.toThrow()
    expect(told).not.toContain('event: ended')
  })
}

test('a request in progress is finished, and a stream asked for after it holds nothing', async () => {
  const share = await serve()
  const socket = connect(share.port, '127.0.0.1')
  let received = ''
  socket.setEncoding('utf8').on('data', (chunk) => (received += chunk))
  socket.on('error', () => {})
  socket.write(
    `PUT ${share.path} HTTP/1.1\r\nHost: test\r\nAuthorization: Bearer ${share.key}\r\n` +
      `Content-Length: ${body.length}\r\n\r\n${body.slice(0, 10)}`,
  )
  // The server has the head of the request and waits for the rest.
  await sleep(200)

  server.kill('SIGTERM')
  await sleep(200)
  socket.write(body.slice(10))
  await expect.poll(() => received).toMatch(/^HTTP\/1\.1 204 /)
  socket.write(`GET ${share.path} HTTP/1.1\r\nHost: test\r\n\r\n`)

  await expect(share.exit()).resolves.toBe(143)
  expect(received).not.toContain('event:')
  socket.destroy()
})
