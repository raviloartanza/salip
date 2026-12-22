// Derives the whole icon set from the application's copy of the black logo file.
// Run `npm run icons` again after that file is replaced.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import sharp from 'sharp'

// DESIGN.md, Logo: Signal orange, oklch(0.70 0.20 45), in both theme modes.
const BACKGROUND = '#fe6a00'

type Canvas = {
  width: number
  height?: number
  /** Width and height of the logo, centred. */
  side: number
  radius?: number
  /** Width in pixels, when it is not the width of the drawing. */
  pixels?: number
}

function draw(logo: string, { width, height = width, side, radius = 0, pixels = width }: Canvas) {
  const viewBox = /<svg[^>]*\sviewBox="([^"]+)"/.exec(logo)?.[1]
  if (!viewBox) throw new Error('the logo file has no viewBox')
  // The file's own shapes, unchanged, inside a frame that places them.
  const shapes = logo.slice(logo.indexOf('>', logo.indexOf('<svg')) + 1, logo.lastIndexOf('</svg>'))
  const scale = pixels / width

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${pixels}" height="${height * scale}" viewBox="0 0 ${width} ${height}">` +
    `<rect width="${width}" height="${height}" rx="${radius}" fill="${BACKGROUND}"/>` +
    `<svg x="${(width - side) / 2}" y="${(height - side) / 2}" width="${side}" height="${side}" viewBox="${viewBox}" fill="none">${shapes}</svg>` +
    `</svg>`
  )
}

const raster = (svg: string) => sharp(Buffer.from(svg))
const opaque = (svg: string) => raster(svg).removeAlpha().png().toBuffer()

/** An ICO file that holds each image as a PNG. */
function ico(images: { size: number; png: Buffer }[]) {
  const header = Buffer.alloc(6 + images.length * 16)
  header.writeUInt16LE(1, 2) // type: icon
  header.writeUInt16LE(images.length, 4)
  let offset = header.length
  images.forEach(({ size, png }, i) => {
    const entry = 6 + i * 16
    header.writeUInt8(size, entry)
    header.writeUInt8(size, entry + 1)
    header.writeUInt16LE(1, entry + 4) // colour planes
    header.writeUInt16LE(32, entry + 6) // bits per pixel
    header.writeUInt32LE(png.length, entry + 8)
    header.writeUInt32LE(offset, entry + 12)
    offset += png.length
  })
  return Buffer.concat([header, ...images.map(({ png }) => png)])
}

/** Every icon, by its path in the project. */
export async function renderIcons(logo: string): Promise<Record<string, Buffer>> {
  // A 16 px grid with a 2 px margin keeps every bar of the logo on whole pixels.
  const favicon = { width: 16, side: 12, radius: 3.2 }
  const sizes = [16, 32, 48]
  const favicons = await Promise.all(
    sizes.map(async (size) => ({
      size,
      png: await raster(draw(logo, { ...favicon, pixels: size })).ensureAlpha().png().toBuffer(),
    })),
  )

  return {
    'src/app/icon.svg': Buffer.from(draw(logo, favicon)),
    'src/app/favicon.ico': ico(favicons),
    'src/app/apple-icon.png': await opaque(draw(logo, { width: 180, side: 120 })),
    'src/app/opengraph-image.png': await opaque(draw(logo, { width: 1200, height: 630, side: 360 })),
    'public/icons/icon-192.png': await opaque(draw(logo, { width: 192, side: 144 })),
    'public/icons/icon-512.png': await opaque(draw(logo, { width: 512, side: 384 })),
    // Smaller, to stay inside the circle that a launcher may cut out.
    'public/icons/icon-maskable-512.png': await opaque(draw(logo, { width: 512, side: 320 })),
  }
}

if (import.meta.main) {
  const root = new URL('../', import.meta.url)
  const logo = await readFile(new URL('public/logo/salip_black.svg', root), 'utf8')
  for (const [path, data] of Object.entries(await renderIcons(logo))) {
    const file = new URL(path, root)
    await mkdir(new URL('.', file), { recursive: true })
    await writeFile(file, data)
  }
}
