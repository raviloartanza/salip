// The build as `serve-build.mjs` serves it, with a share of eight players to watch, for `test:perf`.
import { setTimeout as sleep } from 'node:timers/promises'
import { ID, KEY } from './perf-share.mjs'
import './serve-build.mjs'

const snapshot = {
  version: 1,
  name: 'Friday final',
  winRule: 'highest',
  status: 'live',
  round: { last: 7, count: 20 },
  standings: ['Dina', 'Raka', 'Bimo', 'Sari', 'Tono', 'Wulan', 'Agus', 'Maya'].map((name, place) => ({
    id: name,
    name,
    total: 180 - place * 25,
    rank: place + 1,
    change: 0,
  })),
}

/** The server answers a moment after it was imported. */
async function share() {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fetch(`http://127.0.0.1:${process.env.PORT}/api/shares/${ID}`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${KEY}` },
        body: JSON.stringify(snapshot),
      })
    } catch (error) {
      if (attempt === 100) throw error
      await sleep(100)
    }
  }
}

const { status } = await share()
if (status !== 201) throw new Error(`The share was not made: ${status}`)
console.log('Share made')
