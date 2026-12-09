import type { ReactNode } from 'react'
import { THEME_COLORS as C } from '../identity/theme.ts'

// El Guardián de la muralla (Fase 6, Paso A): personaje ORIGINAL, dibujado con los colores del
// estilo A "Ciudad amurallada" (muralla, almagre, ocre y arena). Tres propuestas para que Camila
// elija una, cada una en 3 poses:
// - sereno: un vigía de la muralla con sombrero de ala ancha, poncho almagre y farol.
// - portada: una portada de la muralla con cara, brazos y pies (el mismo arco del logotipo).
// - baluarte: un torreón de adobe con almenas y un banderín almagre.
// Poses: saluda (al empezar), señala (en cada tramo del paseo) y celebra (al llegar o acertar).
// Todo es SVG: sin imágenes ni librerías. Mira hacia ti; "señala" apunta hacia el costado del dibujo.

export type GuardianDesign = 'sereno' | 'portada' | 'baluarte'
export type GuardianPose = 'saluda' | 'senala' | 'celebra'

export const GUARDIAN_DESIGNS: { id: GuardianDesign; title: string; name: string; idea: string }[] = [
  { id: 'sereno', title: 'El sereno del farol', name: 'Lucio', idea: 'Un vigía de la muralla que alumbra el camino con su farol.' },
  { id: 'portada', title: 'La portada viva', name: 'Portadín', idea: 'Una de las portadas de la muralla, que se echa a andar para acompañarte.' },
  { id: 'baluarte', title: 'El baluarte', name: 'Balú', idea: 'Un torreón de adobe, como los restos de la muralla, con su banderín.' },
]

export const GUARDIAN_POSES: { id: GuardianPose; label: string }[] = [
  { id: 'saluda', label: 'Saluda' },
  { id: 'senala', label: 'Señala' },
  { id: 'celebra', label: 'Celebra' },
]

const SKIN = '#c68b59'
const ADOBE = '#c99a6b'

interface GuardianProps {
  design: GuardianDesign
  pose: GuardianPose
  size?: number
  className?: string
  /** Texto para lectores de pantalla; sin él, el dibujo es decorativo. */
  label?: string
}

export function Guardian({ design, pose, size = 120, className = '', label }: GuardianProps) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true }
  return (
    <svg viewBox="0 0 120 160" width={size} height={(size * 160) / 120} className={className} {...a11y}>
      <ellipse cx={60} cy={153} rx={30} ry={4.5} fill={C.ink} opacity={0.13} />
      {design === 'sereno' && <Sereno pose={pose} />}
      {design === 'portada' && <Portada pose={pose} />}
      {design === 'baluarte' && <Baluarte pose={pose} />}
    </svg>
  )
}

/** Un brazo (hombro → codo → mano) con su mano redonda. */
function Arm({ points, color, hand = SKIN, width = 8 }: { points: [number, number][]; color: string; hand?: string; width?: number }) {
  const [hx, hy] = points[points.length - 1]
  return (
    <g>
      <polyline points={points.map((p) => p.join(',')).join(' ')} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={hx} cy={hy} r={width * 0.62} fill={hand} />
    </g>
  )
}

/** Ojos y sonrisa (la sonrisa es más grande al celebrar). */
function Face({ cx, cy, pose, ink = C.ink, cheeks = true }: { cx: number; cy: number; pose: GuardianPose; ink?: string; cheeks?: boolean }) {
  const happy = pose === 'celebra'
  return (
    <g>
      {happy ? (
        <>
          <path d={`M${cx - 10} ${cy} q3 -4 6 0`} fill="none" stroke={ink} strokeWidth={2.2} strokeLinecap="round" />
          <path d={`M${cx + 4} ${cy} q3 -4 6 0`} fill="none" stroke={ink} strokeWidth={2.2} strokeLinecap="round" />
        </>
      ) : (
        <>
          <circle cx={cx - 7} cy={cy} r={2.4} fill={ink} />
          <circle cx={cx + 7} cy={cy} r={2.4} fill={ink} />
        </>
      )}
      {cheeks && (
        <>
          <circle cx={cx - 11} cy={cy + 6} r={2.6} fill={C.almagre} opacity={0.25} />
          <circle cx={cx + 11} cy={cy + 6} r={2.6} fill={C.almagre} opacity={0.25} />
        </>
      )}
      <path d={happy ? `M${cx - 6} ${cy + 7} q6 7 12 0 z` : `M${cx - 5} ${cy + 7} q5 4 10 0`} fill={happy ? ink : 'none'} stroke={ink} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </g>
  )
}

/** El farol: gancho, cuerpo de vidrio con llama y un halo de luz. */
function Lantern({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <circle cx={x} cy={y + 13} r={15} fill={C.ochre} opacity={0.22} />
      <path d={`M${x} ${y - 4} v4`} stroke={C.wall} strokeWidth={2} />
      <path d={`M${x - 6} ${y + 2} h12 l2 4 h-16 z`} fill={C.wall} />
      <rect x={x - 7} y={y + 6} width={14} height={15} rx={2} fill={C.ochreSoft} stroke={C.wall} strokeWidth={2} />
      <path d={`M${x} ${y + 9} q4 5 0 9 q-4 -4 0 -9 z`} fill={C.almagre} />
      <path d={`M${x - 8} ${y + 21} h16 v3 h-16 z`} fill={C.wall} />
    </g>
  )
}

// ── 1. El sereno del farol ───────────────────────────────────────
function Sereno({ pose }: { pose: GuardianPose }) {
  const lift = pose === 'celebra' ? -5 : 0
  // Brazo libre (a un costado del dibujo) y brazo del farol (al otro).
  const free: Record<GuardianPose, [number, number][]> = {
    saluda: [[45, 86 + lift], [31, 74 + lift], [27, 55 + lift]],
    senala: [[45, 86 + lift], [28, 86 + lift], [14, 82 + lift]],
    celebra: [[45, 86 + lift], [33, 68 + lift], [30, 50 + lift]],
  }
  const lamp: Record<GuardianPose, [number, number][]> = {
    saluda: [[75, 86 + lift], [86, 98 + lift], [90, 108 + lift]],
    senala: [[75, 86 + lift], [86, 98 + lift], [90, 108 + lift]],
    celebra: [[75, 86 + lift], [88, 70 + lift], [92, 54 + lift]],
  }
  const hand = lamp[pose][2]
  return (
    <g>
      {pose === 'celebra' && <Sparks />}
      {/* Piernas y zapatos */}
      <g transform={`translate(0 ${lift})`}>
        <rect x={48} y={124} width={9} height={22} rx={3} fill={C.wall} />
        <rect x={63} y={124} width={9} height={22} rx={3} fill={C.wall} />
        <ellipse cx={51} cy={148} rx={8} ry={4} fill={C.ink} />
        <ellipse cx={69} cy={148} rx={8} ry={4} fill={C.ink} />
        {/* Poncho almagre con una franja ocre de rombos */}
        <path d="M34 130 L44 80 Q60 72 76 80 L86 130 Q60 136 34 130 Z" fill={C.almagre} />
        <path d="M36 120 Q60 126 84 120 L85 126 Q60 132 35 126 Z" fill={C.ochre} />
        {[44, 52, 60, 68, 76].map((x) => (
          <path key={x} d={`M${x} ${121 + (x === 60 ? 2.5 : x === 52 || x === 68 ? 2 : 1)} l3 3 l-3 3 l-3 -3 z`} fill={C.wall} />
        ))}
        {/* Cabeza */}
        <circle cx={60} cy={60} r={18} fill={SKIN} />
        <Face cx={60} cy={62} pose={pose} />
        {/* Sombrero de ala ancha con cinta ocre */}
        <ellipse cx={60} cy={45} rx={31} ry={6.5} fill={C.wall} />
        <path d="M45 46 Q46 25 60 25 Q74 25 75 46 Z" fill={C.wall} />
        <rect x={45.5} y={38} width={29} height={4.5} fill={C.ochre} />
      </g>
      <Arm points={free[pose]} color={C.almagre} />
      <Arm points={lamp[pose]} color={C.almagre} />
      <Lantern x={hand[0]} y={hand[1] + 2} />
      {pose === 'senala' && <path d="M8 82 l-5 -3 v6 z" fill={SKIN} />}
    </g>
  )
}

// ── 2. La portada viva ───────────────────────────────────────────
function Portada({ pose }: { pose: GuardianPose }) {
  const lift = pose === 'celebra' ? -6 : 0
  const left: Record<GuardianPose, [number, number][]> = {
    saluda: [[31, 96 + lift], [19, 84 + lift], [16, 66 + lift]],
    senala: [[31, 96 + lift], [16, 94 + lift], [6, 90 + lift]],
    celebra: [[31, 96 + lift], [20, 78 + lift], [18, 60 + lift]],
  }
  const right: Record<GuardianPose, [number, number][]> = {
    saluda: [[89, 96 + lift], [99, 108 + lift], [101, 120 + lift]],
    senala: [[89, 96 + lift], [99, 108 + lift], [101, 120 + lift]],
    celebra: [[89, 96 + lift], [100, 78 + lift], [102, 60 + lift]],
  }
  return (
    <g>
      {pose === 'celebra' && <Sparks />}
      <Arm points={left[pose]} color={C.wall} hand={C.ochre} width={7} />
      <Arm points={right[pose]} color={C.wall} hand={C.ochre} width={7} />
      <g transform={`translate(0 ${lift})`}>
        {/* Pies */}
        <ellipse cx={42} cy={148} rx={11} ry={4.5} fill={C.ink} />
        <ellipse cx={78} cy={148} rx={11} ry={4.5} fill={C.ink} />
        {/* La portada: dos pilares, el arco y la cornisa */}
        <path d="M30 146 V74 A30 30 0 0 1 90 74 V146 Z" fill={C.wall} />
        <rect x={26} y={70} width={68} height={6} rx={2} fill={C.ochre} />
        <path d="M54 40 h12 l-2 9 h-8 z" fill={C.ochre} />
        {/* El vano de la puerta (por donde se entra) */}
        <path d="M44 146 V112 A16 16 0 0 1 76 112 V146 Z" fill={C.ground} />
        <path d="M44 146 V112 A16 16 0 0 1 76 112 V146" fill="none" stroke={C.ochre} strokeWidth={2.5} />
        {/* Hiladas de piedra */}
        {[86, 98].map((y) => (
          <g key={y}>
            <path d={`M30 ${y} h12 M78 ${y} h12`} stroke={C.wallHover} strokeWidth={1.5} />
          </g>
        ))}
        {/* Cara, sobre el vano */}
        <circle cx={53} cy={90} r={6} fill={C.onWall} />
        <circle cx={67} cy={90} r={6} fill={C.onWall} />
        {pose === 'celebra' ? (
          <>
            <path d="M49 91 q4 -5 8 0 M63 91 q4 -5 8 0" fill="none" stroke={C.ink} strokeWidth={2.2} strokeLinecap="round" />
          </>
        ) : (
          <>
            <circle cx={pose === 'senala' ? 51.5 : 53} cy={91} r={2.6} fill={C.ink} />
            <circle cx={pose === 'senala' ? 65.5 : 67} cy={91} r={2.6} fill={C.ink} />
          </>
        )}
        <path d={pose === 'celebra' ? 'M54 100 q6 6 12 0 z' : 'M55 100 q5 3.5 10 0'} fill={pose === 'celebra' ? C.onWall : 'none'} stroke={C.onWall} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      </g>
      {pose === 'senala' && <path d="M1 90 l-1 0 l5 -4 v8 z" fill={C.ochre} />}
    </g>
  )
}

// ── 3. El baluarte ───────────────────────────────────────────────
function Baluarte({ pose }: { pose: GuardianPose }) {
  const lift = pose === 'celebra' ? -6 : 0
  const free: Record<GuardianPose, [number, number][]> = {
    saluda: [[33, 92 + lift], [22, 80 + lift], [19, 62 + lift]],
    senala: [[33, 92 + lift], [18, 92 + lift], [8, 88 + lift]],
    celebra: [[33, 92 + lift], [22, 74 + lift], [20, 56 + lift]],
  }
  const flag: Record<GuardianPose, [number, number][]> = {
    saluda: [[87, 92 + lift], [97, 102 + lift], [99, 112 + lift]],
    senala: [[87, 92 + lift], [97, 102 + lift], [99, 112 + lift]],
    celebra: [[87, 92 + lift], [98, 76 + lift], [100, 60 + lift]],
  }
  const [fx, fy] = flag[pose][2]
  return (
    <g>
      {pose === 'celebra' && <Sparks />}
      {/* Banderín almagre en su asta */}
      <path d={`M${fx} ${fy + 14} V${fy - 34}`} stroke={C.wall} strokeWidth={3} strokeLinecap="round" />
      <path d={`M${fx + 1} ${fy - 34} l20 6 l-20 6 z`} fill={C.almagre} />
      <Arm points={free[pose]} color={C.wall} hand={ADOBE} width={7} />
      <Arm points={flag[pose]} color={C.wall} hand={ADOBE} width={7} />
      <g transform={`translate(0 ${lift})`}>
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
        {/* Saetera (la ventanita del torreón) hace de boca cuando celebra */}
        <Face cx={60} cy={86} pose={pose} cheeks />
      </g>
      {pose === 'senala' && <path d="M3 88 l5 -4 v8 z" fill={ADOBE} />}
    </g>
  )
}

/** Chispas ocre alrededor (solo al celebrar). */
function Sparks() {
  return (
    <g fill={C.ochre}>
      {[[14, 30], [104, 26], [8, 110], [112, 104], [60, 8]].map(([x, y]) => (
        <path key={`${x}-${y}`} d={`M${x} ${y - 5} l1.6 3.4 l3.4 1.6 l-3.4 1.6 l-1.6 3.4 l-1.6 -3.4 l-3.4 -1.6 l3.4 -1.6 z`} />
      ))}
    </g>
  )
}

/** Globo de diálogo del Guardián (las frases del paseo). */
export function SpeechBubble({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`relative rounded-card border-2 border-wall bg-surface px-3.5 py-2.5 text-[15px] leading-snug text-ink shadow-sm ${className}`}>
      <span aria-hidden="true" className="absolute -left-[9px] top-5 h-4 w-4 rotate-45 border-b-2 border-l-2 border-wall bg-surface" />
      {children}
    </div>
  )
}
