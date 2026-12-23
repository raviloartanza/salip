import type { Metadata, Viewport } from 'next'
import { Antonio, Archivo } from 'next/font/google'
import { Cursor } from '@/motion/cursor'
import { BACKGROUND, themeScript } from './theme'
import './globals.css'
import { storedScript } from './stored-script'

const archivo = Archivo({ subsets: ['latin'], axes: ['wdth'], variable: '--font-archivo' })
// The application's name alone, which few pages show: it is fetched when one does.
const antonio = Antonio({
  subsets: ['latin'],
  weight: '700',
  variable: '--font-antonio',
  preload: false,
})

/** The one markup written as a string (docs/SECURITY.md): constants, run before the first paint. */
const headScript = `${themeScript};${storedScript}`

export const metadata: Metadata = {
  metadataBase: new URL('https://salip.piloo.site'),
  title: { default: 'Salip | Live Scoreboard', template: '%s | Salip' },
  description:
    'Keep the score of any match played for points, round by round, and watch the standings move as a poster.',
}

export const viewport: Viewport = {
  // The page draws into the areas of a notch and a home bar, and keeps its content clear of them.
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: BACKGROUND.light },
    { media: '(prefers-color-scheme: dark)', color: BACKGROUND.dark },
  ],
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    // The scripts in the head set attributes here before React reads the page.
    <html
      lang="en"
      className={`${archivo.variable} ${antonio.variable} antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: headScript }} />
      </head>
      <body>
        {children}
        <Cursor />
      </body>
    </html>
  )
}
