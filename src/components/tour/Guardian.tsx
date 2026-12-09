import type { ReactNode } from 'react'
import { THEME_COLORS as C } from '../identity/theme.ts'

// Balú, el Guardián de la muralla (Fase 6): personaje ORIGINAL, un torreón de adobe con almenas,
// como los restos de la muralla, dibujado con los colores del estilo A "Ciudad amurallada".
// Elegido por Camila en el Paso A, sin banderín. (Las otras dos propuestas, el sereno del farol
// y la portada viva, quedaron en el historial de Git.)
// Poses: saluda (al empezar), señala (en cada tramo del paseo) y celebra (al llegar o acertar).
// Todo es SVG: sin imágenes ni librerías. Mira hacia ti; "señala" apunta hacia un costado del dibujo.

export type GuardianPose = 'saluda' | 'senala' | 'celebra'

export const GUARDIAN_NAME = 'Balú'

export const GUARDIAN_POSES: { id: GuardianPose; label: string }[] = [
  { id: 'saluda', label: 'Saluda' },
  { id: 'senala', label: 'Señala' },
  { id: 'celebra', label: 'Celebra' },
]

const ADOBE = '#c99a6b'

const POSE_WORD: Record<GuardianPose, string> = { saluda: 'saludando', senala: 'señalando', celebra: 'celebrando' }

interface GuardianProps {
  pose: GuardianPose
  size?: number
  className?: string
  /** Si es true, el dibujo es decorativo (lo dice el texto de al lado). */
  decorative?: boolean
}

/** Balú en una pose. Tiene un balanceo suave (clase guardian-bob) que respeta "reducir movimiento". */
export function Guardian({ pose, size = 120, className = '', decorative = false }: GuardianProps) {
  const a11y = decorative ? { 'aria-hidden': true } : { role: 'img', 'aria-label': `${GUARDIAN_NAME}, ${POSE_WORD[pose]}` }
  const lift = pose === 'celebra' ? -6 : 0
  // Brazos: hombro → codo → mano. El de la izquierda del dibujo saluda, señala o se levanta.
  const left: Record<GuardianPose, [number, number][]> = {
    saluda: [[33, 92], [22, 80], [19, 62]],
    senala: [[33, 92], [18, 92], [7, 88]],
    celebra: [[33, 92], [22, 74], [20, 56]],
  }
  const right: Record<GuardianPose, [number, number][]> = {
    saluda: [[87, 92], [97, 102], [99, 114]],
    senala: [[87, 92], [97, 102], [99, 114]],
    celebra: [[87, 92], [98, 74], [100, 56]],
  }
  return (
    <svg viewBox="0 0 120 160" width={size} height={(size * 160) / 120} className={className} {...a11y}>
      <ellipse cx={60} cy={153} rx={30} ry={4.5} fill={C.ink} opacity={0.13} />
      <g className="guardian-bob">
        {pose === 'celebra' && <Sparks />}
        <g transform={`translate(0 ${lift})`}>
          <Arm points={left[pose]} />
          <Arm points={right[pose]} />
          {/* Pies */}
          <ellipse cx={46} cy={148} rx={10} ry={4.5} fill={C.ink} />
          <ellipse cx={74} cy={148} rx={10} ry={4.5} fill={C.ink} />
          {/* Torreón de adobe, un poco más ancho abajo (como un talud) */}
          <path d="M34 64 H86 L90 146 H30 Z" fill={ADOBE} />
          {/* Almenas */}
          {[34, 49, 64, 79].map((x) => (
            <rect key={x} x={x - 0.5} y={52} width={8} height={13} rx={1} fill={C.wall} />
          ))}
          <rect x={33} y={62} width={54} height={6} fill={C.wall} />
          {/* Ladrillos de adobe */}
          {[[38, 112], [62, 112], [48, 122], [72, 122], [36, 132], [58, 132], [76, 132]].map(([x, y]) => (
            <rect key={`${x}-${y}`} x={x} y={y} width={12} height={5} rx={1} fill={C.wall} opacity={0.22} />
          ))}
          <Face pose={pose} />
          {pose === 'senala' && <path d="M1 88 l6 -4.5 v9 z" fill={ADOBE} />}
        </g>
      </g>
    </svg>
  )
}

/** Un brazo color muralla con su mano de adobe. */
function Arm({ points }: { points: [number, number][] }) {
  const [hx, hy] = points[points.length - 1]
  return (
    <g>
      <polyline points={points.map((p) => p.join(',')).join(' ')} fill="none" stroke={C.wall} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={hx} cy={hy} r={4.4} fill={ADOBE} stroke={C.wall} strokeWidth={1.5} />
    </g>
  )
}

/** Ojos, mejillas y sonrisa (más grande al celebrar). */
function Face({ pose }: { pose: GuardianPose }) {
  const [cx, cy] = [60, 86]
  const happy = pose === 'celebra'
  // Al señalar, mira hacia donde apunta.
  const look = pose === 'senala' ? -2 : 0
  return (
    <g>
      {happy ? (
        <path d={`M${cx - 10} ${cy} q3 -4 6 0 M${cx + 4} ${cy} q3 -4 6 0`} fill="none" stroke={C.ink} strokeWidth={2.2} strokeLinecap="round" />
      ) : (
        <>
          <circle cx={cx - 7 + look} cy={cy} r={2.6} fill={C.ink} />
          <circle cx={cx + 7 + look} cy={cy} r={2.6} fill={C.ink} />
        </>
      )}
      <circle cx={cx - 12} cy={cy + 6} r={2.8} fill={C.almagre} opacity={0.28} />
      <circle cx={cx + 12} cy={cy + 6} r={2.8} fill={C.almagre} opacity={0.28} />
      <path
        d={happy ? `M${cx - 6} ${cy + 7} q6 7 12 0 z` : `M${cx - 5} ${cy + 7} q5 4 10 0`}
        fill={happy ? C.ink : 'none'} stroke={C.ink} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"
      />
    </g>
  )
}

/** Chispas ocre alrededor (solo al celebrar). */
function Sparks() {
  return (
    <g fill={C.ochre}>
      {[[14, 30], [104, 26], [8, 110], [112, 104], [60, 10]].map(([x, y]) => (
        <path key={`${x}-${y}`} d={`M${x} ${y - 5} l1.6 3.4 l3.4 1.6 l-3.4 1.6 l-1.6 3.4 l-1.6 -3.4 l-3.4 -1.6 l3.4 -1.6 z`} />
      ))}
    </g>
  )
}

/** Globo de diálogo de Balú (las frases del paseo). La punta señala hacia el dibujo. */
export function SpeechBubble({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`relative rounded-card border-2 border-wall bg-surface px-3.5 py-2.5 text-[16px] leading-snug text-ink shadow-sm ${className}`}>
      <span aria-hidden="true" className="absolute -left-[9px] top-5 h-4 w-4 rotate-45 border-b-2 border-l-2 border-wall bg-surface" />
      {children}
    </div>
  )
}
