import { readFileSync } from 'node:fs'
import sharp from 'sharp'
import { beforeAll, describe, expect, it } from 'vitest'
import { renderIcons } from './make-icons'

const logo = readFileSync(new URL('../public/logo/salip_black.svg', import.meta.url), 'utf8')

const ORANGE = [254, 106, 0]
const BLACK = [18, 14, 12]

let icons: Awaited<ReturnType<typeof renderIcons>>

beforeAll(async () => {
  icons = await renderIcons(logo)
})

async function pixels(png: Buffer) {
  const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true })
  const at = (x: number, y: number) => {
    const i = (y * info.width + x) * info.channels
    return [...data.subarray(i, i + info.channels)]
  }
  return { ...info, at }
}

describe('the icon set', () => {
  it.each([
    // file, canvas width and height, side of the logo on it
    ['src/app/apple-icon.png', 180, 180, 120],
    ['src/app/opengraph-image.png', 1200, 630, 360],
    ['public/icons/icon-192.png', 192, 192, 144],
    ['public/icons/icon-512.png', 512, 512, 384],
    ['public/icons/icon-maskable-512.png', 512, 512, 320],
  ])('draws %s at %i by %i, opaque, the logo on the background', async (path, width, height, side) => {
    const image = await pixels(icons[path])

    expect([image.width, image.height, image.channels]).toEqual([width, height, 3])
    expect(image.at(0, 0)).toEqual(ORANGE)
    // The middle of the logo's top bar.
    expect(image.at(width / 2, height / 2 - (side * 3) / 8)).toEqual(BLACK)
  })

  it('keeps the maskable logo inside the safe zone', async () => {
    const image = await pixels(icons['public/icons/icon-maskable-512.png'])
    let outside = 0
    for (let y = 0; y < 512; y++)
      for (let x = 0; x < 512; x++)
        if (Math.hypot(x + 0.5 - 256, y + 0.5 - 256) > 0.4 * 512 && image.at(x, y)[0] !== ORANGE[0])
          outside++

    expect(outside).toBe(0)
  })

  it('packs 16, 32, and 48 px into favicon.ico, each with see-through corners', async () => {
    const ico = icons['src/app/favicon.ico']
    const count = ico.readUInt16LE(4)
    const entries = Array.from({ length: count }, (_, i) => {
      const entry = 6 + i * 16
      const length = ico.readUInt32LE(entry + 8)
      const offset = ico.readUInt32LE(entry + 12)
      return { size: ico.readUInt8(entry), png: ico.subarray(offset, offset + length) }
    })

    expect(entries.map((entry) => entry.size)).toEqual([16, 32, 48])
    for (const { size, png } of entries) {
      const image = await pixels(png)
      expect([image.width, image.height, image.channels]).toEqual([size, size, 4])
      // Antialiasing may leave a trace of the rounded edge.
      expect(image.at(0, 0)[3]).toBeLessThan(16)
    }
  })

  it('rounds the SVG favicon by a fifth of its width', () => {
    expect(icons['src/app/icon.svg'].toString()).toContain('width="16" height="16" rx="3.2"')
  })
})
