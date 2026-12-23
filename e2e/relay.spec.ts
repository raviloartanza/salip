import { type APIRequestContext, expect, type Page, test } from '@playwright/test'
import { createMatch, renamePlayer } from '../src/match/match'
import { takeSnapshot } from '../src/match/standings'
import { newKey, shareIdOf } from '../src/share/id'

/** A snapshot known again by its first player's name. */
const snapshot = (name: string) => takeSnapshot(renamePlayer(createMatch(['a', 'b']), 'a', name))

/** The limits count by address, and every test of every size runs against the one server. */
const address = () => `10.${crypto.getRandomValues(new Uint8Array(3)).join('.')}`

async function operator(request: APIRequestContext, visitor = address()) {
  const key = newKey()
  const path = `/api/shares/${await shareIdOf(key)}`
  const headers = { Authorization: `Bearer ${key}`, 'CF-Connecting-IP': visitor }
  return {
    path,
    put: (data: unknown) => request.put(path, { headers, data: JSON.stringify(data) }),
    stop: () => request.delete(path, { headers }),
  }
}

type Told = [event: string, name: string]

/** A viewer as a browser is one: an `EventSource` on a page of the application. */
async function watch(page: Page, path: string) {
  const response = page.waitForResponse((answer) => answer.url().endsWith(path))
  await page.evaluate((url) => {
    const told: Told[] = []
    Object.assign(window, { told })
    const stream = new EventSource(url)
    for (const event of ['snapshot', 'ended', 'unknown', 'full']) {
      stream.addEventListener(event, ({ data }: MessageEvent<string>) => {
        told.push([event, data && JSON.parse(data).standings[0].name])
        if (event !== 'snapshot') stream.close()
      })
    }
  }, path)
  return {
    response: await response,
    told: () => page.evaluate(() => (window as unknown as { told: Told[] }).told),
  }
}

test.beforeEach(async ({ page }) => {
  await page.setExtraHTTPHeaders({ 'CF-Connecting-IP': address() })
  await page.goto('/')
})

test('a share is created, watched, updated, and stopped, and its viewer learns of the end', async ({
  page,
  request,
}) => {
  const share = await operator(request)

  expect((await share.put(snapshot('one'))).status()).toBe(201)
  const viewer = await watch(page, share.path)

  expect(viewer.response.headers()).toMatchObject({
    'content-type': 'text/event-stream',
    'cache-control': 'no-cache, no-transform',
  })
  expect(viewer.response.headers()['content-encoding']).toBeUndefined()
  await expect.poll(viewer.told).toEqual([['snapshot', 'one']])

  expect((await share.put(snapshot('two'))).status()).toBe(204)
  await expect.poll(viewer.told).toEqual([
    ['snapshot', 'one'],
    ['snapshot', 'two'],
  ])

  expect((await share.stop()).status()).toBe(204)
  await expect.poll(viewer.told).toEqual([
    ['snapshot', 'one'],
    ['snapshot', 'two'],
    ['ended', ''],
  ])

  const late = await watch(page, share.path)
  await expect.poll(late.told).toEqual([['unknown', '']])
  expect((await share.stop()).status()).toBe(204)
})

test('what is refused says why', async ({ request }) => {
  const visitor = address()
  const share = await operator(request, visitor)
  const other = await operator(request, visitor)
  const answerTo = async (response: Awaited<ReturnType<typeof share.put>>) => [
    response.status(),
    await response.json(),
  ]

  await expect(answerTo(await share.put({}))).resolves.toEqual([400, { error: 'invalid' }])
  await expect(answerTo(await share.put('x'.repeat(100_000)))).resolves.toEqual([
    413,
    { error: 'size' },
  ])
  await expect(
    answerTo(
      await request.delete(share.path, { headers: { Authorization: `Bearer ${newKey()}` } }),
    ),
  ).resolves.toEqual([401, { error: 'key' }])

  // Each of the two attempts above was a new share of this address: eight are left of the ten.
  for (let i = 0; i < 8; i++) {
    expect((await (await operator(request, visitor)).put(snapshot('x'))).status()).toBe(201)
  }
  await expect(answerTo(await other.put(snapshot('x')))).resolves.toEqual([429, { error: 'rate' }])
})
