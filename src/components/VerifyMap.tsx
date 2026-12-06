import type { ReactNode } from 'react'
import type {
  Doubt,
  EntryPoint,
  Intersection,
  Landmark,
  Segment,
  Street,
} from '../data/types.ts'
import { CATEGORY_COLORS } from './categories.ts'

// Dibujo en SVG del mapa, generado SOLO desde los datos (no usa la imagen).
// Sirve para comparar a ojo con la imagen de referencia. Orientación: la de la imagen.

const COLORS = {
  background: '#f5efe4',
  street: '#ffffff',
  streetEdge: '#c9bfae',
  ring: '#94a3b8',
  pedestrian: '#e9c98f',
  arrow: '#1e293b',
  node: '#64748b',
  entry: '#78716c',
  pendingDoubt: '#dc2626',
  osmDifference: '#facc15',
}

interface VerifyMapProps {
  streets: Street[]
  intersections: Intersection[]
  segments: Segment[]
  landmarks: Landmark[]
  entries: EntryPoint[]
  doubts: Doubt[]
  /** Ancho del SVG en % del contenedor (100 = cabe justo; más = zoom). */
  widthPercent: number
}

/**
 * Ángulo en grados, ajustado para que el texto nunca quede de cabeza.
 * Queda en [-90, 90): los textos verticales se leen de abajo hacia arriba, como en la imagen.
 */
function readableAngle(dx: number, dy: number): number {
  let deg = (Math.atan2(dy, dx) * 180) / Math.PI
  if (deg >= 90) deg -= 180
  if (deg < -90) deg += 180
  return deg
}

function VerifyMap({
  streets,
  intersections,
  segments,
  landmarks,
  entries,
  doubts,
  widthPercent,
}: VerifyMapProps) {
  const node = new Map(intersections.map((n) => [n.id, n]))
  const streetById = new Map(streets.map((s) => [s.id, s]))

  // Límites del dibujo: todo lo que se dibuja, más un margen.
  const xs = [
    ...intersections.map((n) => n.x),
    ...landmarks.map((l) => l.x),
    ...entries.map((e) => e.outerX),
  ]
  const ys = [
    ...intersections.map((n) => n.y),
    ...landmarks.map((l) => l.y),
    ...entries.map((e) => e.outerY),
  ]
  const margin = 90
  const minX = Math.min(...xs) - margin
  const minY = Math.min(...ys) - margin
  const width = Math.max(...xs) - minX + margin
  const height = Math.max(...ys) - minY + margin

  // Una etiqueta por calle (dos para la Av. España). Se elige la cuadra más
  // larga y más lejana a los lugares, para que el nombre no quede tapado.
  const distanceToLandmarks = (x: number, y: number) =>
    Math.min(...landmarks.map((l) => Math.hypot(l.x - x, l.y + 20 - y)))
  const labelSegmentIds = new Set<string>()
  for (const street of streets) {
    const own = segments.filter((s) => s.streetId === street.id)
    if (own.length === 0) continue
    if (street.axis === 'ring') {
      labelSegmentIds.add(own[Math.floor(own.length * 0.1)].id)
      labelSegmentIds.add(own[Math.floor(own.length * 0.6)].id)
      continue
    }
    let best = own[0]
    let bestScore = -Infinity
    for (const s of own) {
      const a = node.get(s.from)!
      const b = node.get(s.to)!
      const length = Math.hypot(b.x - a.x, b.y - a.y)
      const clearance = distanceToLandmarks((a.x + b.x) / 2, (a.y + b.y) / 2)
      const score = Math.min(clearance, 160) + length * 0.3
      if (score > bestScore) {
        bestScore = score
        best = s
      }
    }
    labelSegmentIds.add(best.id)
  }

  // Elementos a resaltar según las dudas pendientes.
  const pending = doubts.filter((d) => d.status === 'pending')
  const highlights: ReactNode[] = []
  for (const d of pending) {
    const color = d.kind === 'osm' ? COLORS.osmDifference : COLORS.pendingDoubt
    const segs = segments.filter(
      (s) => d.streetIds?.includes(s.streetId) || d.segmentIds?.includes(s.id),
    )
    for (const s of segs) {
      const a = node.get(s.from)!
      const b = node.get(s.to)!
      highlights.push(
        <line
          key={`h-${d.id}-${s.id}`}
          x1={a.x} y1={a.y} x2={b.x} y2={b.y}
          stroke={color} strokeWidth={56} strokeLinecap="round"
        />,
      )
    }
    for (const id of d.intersectionIds ?? []) {
      const n = node.get(id)
      if (!n) continue
      highlights.push(
        <circle key={`h-${d.id}-${id}`} cx={n.x} cy={n.y} r={40} fill={color} />,
      )
    }
    for (const id of d.landmarkIds ?? []) {
      const l = landmarks.find((x) => x.id === id)
      if (!l) continue
      highlights.push(
        <circle
          key={`h-${d.id}-${id}`}
          cx={l.x} cy={l.y} r={34} fill="none" stroke={color} strokeWidth={12}
        />,
      )
    }
  }

  return (
    <svg
      viewBox={`${minX} ${minY} ${width} ${height}`}
      style={{ width: `${widthPercent}%`, height: 'auto', display: 'block' }}
      role="img"
      aria-label="Mapa del Centro Histórico de Trujillo dibujado desde los datos"
    >
      <rect x={minX} y={minY} width={width} height={height} fill={COLORS.background} />

      {/* Entradas: línea punteada hacia afuera del óvalo */}
      {entries.map((e) => {
        const n = node.get(e.intersectionId)!
        return (
          <line
            key={e.id}
            x1={n.x} y1={n.y} x2={e.outerX} y2={e.outerY}
            stroke={COLORS.entry} strokeWidth={10} strokeDasharray="24 16"
          />
        )
      })}

      {/* Bordes y relleno de las calles */}
      {segments.map((s) => {
        const a = node.get(s.from)!
        const b = node.get(s.to)!
        const ring = streetById.get(s.streetId)?.axis === 'ring'
        return (
          <line
            key={`edge-${s.id}`}
            x1={a.x} y1={a.y} x2={b.x} y2={b.y}
            stroke={ring ? COLORS.ring : COLORS.streetEdge}
            strokeWidth={ring ? 44 : 34} strokeLinecap="round"
          />
        )
      })}
      {segments.map((s) => {
        const a = node.get(s.from)!
        const b = node.get(s.to)!
        const ring = streetById.get(s.streetId)?.axis === 'ring'
        const pedestrian = s.flow === 'pedestrian'
        return (
          <line
            key={`fill-${s.id}`}
            x1={a.x} y1={a.y} x2={b.x} y2={b.y}
            stroke={pedestrian ? COLORS.pedestrian : COLORS.street}
            strokeWidth={ring ? 34 : 26} strokeLinecap="round"
            strokeDasharray={pedestrian ? '18 10' : undefined}
          />
        )
      })}

      {/* Resaltado de dudas: encima de las calles, debajo de flechas y nombres */}
      <g opacity={0.6}>{highlights}</g>

      {/* Esquinas */}
      {intersections.map((n) => (
        <circle key={n.id} cx={n.x} cy={n.y} r={6} fill={COLORS.node} />
      ))}

      {/* Flechas de sentido en las cuadras de un solo sentido */}
      {/* (la cuadra que lleva el nombre no lleva flecha, para no taparlo) */}
      {segments
        .filter((s) => s.flow === 'oneway' && !labelSegmentIds.has(s.id))
        .map((s) => {
          const a = node.get(s.from)!
          const b = node.get(s.to)!
          const x = (a.x + b.x) / 2
          const y = (a.y + b.y) / 2
          const deg = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI
          return (
            <path
              key={`arrow-${s.id}`}
              d="M 14 0 L -10 -11 L -10 11 Z"
              fill={COLORS.arrow}
              transform={`translate(${x} ${y}) rotate(${deg})`}
            />
          )
        })}

      {/* Nombres de calles, siempre legibles */}
      {segments
        .filter((s) => labelSegmentIds.has(s.id))
        .map((s) => {
          const a = node.get(s.from)!
          const b = node.get(s.to)!
          const street = streetById.get(s.streetId)!
          const x = (a.x + b.x) / 2
          const y = (a.y + b.y) / 2
          return (
            <text
              key={`label-${s.id}`}
              x={x} y={y}
              transform={`rotate(${readableAngle(b.x - a.x, b.y - a.y)} ${x} ${y})`}
              textAnchor="middle" dominantBaseline="central"
              fontSize={30} fontWeight={800} fill="#1c1917"
              stroke="#ffffff" strokeWidth={8} paintOrder="stroke"
            >
              {street.name}
            </text>
          )
        })}

      {/* Lugares de referencia */}
      {landmarks.map((l) => (
        <g key={l.id}>
          <circle
            cx={l.x} cy={l.y} r={16}
            fill={CATEGORY_COLORS[l.category]} stroke="#ffffff" strokeWidth={4}
          />
          <text
            x={l.x} y={l.y + 38}
            textAnchor="middle" fontSize={20} fontWeight={700} fill="#1e293b"
            stroke="#ffffff" strokeWidth={6} paintOrder="stroke"
          >
            {l.name}
          </text>
        </g>
      ))}

      {/* Nombres de las entradas, a lo largo de su línea y un poco al costado */}
      {entries.map((e) => {
        const n = node.get(e.intersectionId)!
        const dx = e.outerX - n.x
        const dy = e.outerY - n.y
        const length = Math.hypot(dx, dy)
        const offset = 30 // separación del texto respecto a la línea
        const x = n.x + dx * 0.6 + (-dy / length) * offset
        const y = n.y + dy * 0.6 + (dx / length) * offset
        return (
          <text
            key={`entry-label-${e.id}`}
            x={x} y={y}
            transform={`rotate(${readableAngle(e.outerX - n.x, e.outerY - n.y)} ${x} ${y})`}
            textAnchor="middle" dominantBaseline="central"
            fontSize={26} fontWeight={700} fill={COLORS.entry}
            stroke={COLORS.background} strokeWidth={8} paintOrder="stroke"
          >
            {e.name}
          </text>
        )
      })}
    </svg>
  )
}

export default VerifyMap
