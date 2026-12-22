import type { Metadata } from 'next'
import { SharedBoard } from './shared-board'

// A scoreboard link is for those it was given to (docs/SECURITY.md, Data Protection).
export const metadata: Metadata = {
  title: 'Scoreboard',
  robots: { index: false, follow: false },
}

export default async function SharedPage({ params }: PageProps<'/s/[id]'>) {
  const { id } = await params
  return <SharedBoard id={id} />
}
