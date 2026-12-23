import type { CSSProperties } from 'react'
import { encode } from 'uqr'

/** The margin a scanner needs around the code, in modules. */
const QUIET_ZONE = 4

/** Black on white in both theme modes, drawn from the matrix: the link goes to no QR service. */
export function QrCode({ text, label }: { text: string; label: string }) {
  const { data, size } = encode(text, { ecc: 'M', border: QUIET_ZONE })
  // Each row on its own, so that the code can build up row by row.
  const rows = data.map((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : '')).join(''))
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      className="qr-code"
    >
      <rect width={size} height={size} className="fill-white" />
      {rows.map(
        (d, y) =>
          d && (
            <path key={y} d={d} className="qr-row fill-black" style={{ '--r': y } as CSSProperties} />
          ),
      )}
    </svg>
  )
}
