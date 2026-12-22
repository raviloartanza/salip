import type { Metadata, Viewport } from 'next'
import { Antonio, Martian_Mono, Saira } from 'next/font/google'
import { BACKGROUND, themeScript } from './theme'
import './globals.css'

const saira = Saira({ subsets: ['latin'], axes: ['wdth'], variable: '--font-saira' })
const martianMono = Martian_Mono({
  subsets: ['latin'],
  axes: ['wdth'],
  variable: '--font-martian-mono',
})
const antonio = Antonio({ subsets: ['latin'], weight: '700', variable: '--font-antonio' })

export const metadata: Metadata = {
  metadataBase: new URL('https://salip.piloo.site'),
  title: { default: 'Salip | Live Scoreboard', template: '%s | Salip' },
  description:
    'Keep the score of any match played for points, round by round, and watch the standings like a live broadcast.',
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: BACKGROUND.light },
    { media: '(prefers-color-scheme: dark)', color: BACKGROUND.dark },
  ],
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    // The theme script sets an attribute here before React reads the page.
    <html
      lang="en"
      className={`${saira.variable} ${martianMono.variable} ${antonio.variable} antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  )
}
