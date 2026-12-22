import Image from 'next/image'

// A placeholder until the Table takes this page.
export default function Home() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 p-4">
      <Image
        src="/logo/salip_black.svg"
        alt=""
        width={128}
        height={128}
        loading="eager"
        className="dark:hidden"
      />
      <Image
        src="/logo/salip_white.svg"
        alt=""
        width={128}
        height={128}
        loading="eager"
        className="hidden dark:block"
      />
      <h1 className="font-name text-2xl font-bold uppercase">Salip</h1>
    </main>
  )
}
