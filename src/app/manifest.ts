import type { MetadataRoute } from 'next'
import { BACKGROUND } from './theme'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Salip',
    short_name: 'Salip',
    start_url: '/',
    display: 'standalone',
    background_color: BACKGROUND.light,
    theme_color: BACKGROUND.light,
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      {
        src: '/icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  }
}
