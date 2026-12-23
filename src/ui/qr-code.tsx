import { encode } from 'uqr'

/** The margin a scanner needs around the code, in modules. */
const QUIET_ZONE = 4

/** Black on white in both theme modes, drawn from the matrix: the link goes to no QR service. */
export function QrCode({ text, label }: { text: string; label: string }) {
  const { data, size } = encode(text, { ecc: 'M', border: QUIET_ZONE })
  const dark = data.flatMap((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : '')))
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      className="qr-code"
    >
      <rect width={size} height={size} className="fill-white" />
      <path d={dark.join('')} className="fill-black" />
    </svg>
  )
}
