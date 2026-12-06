import type { ReactNode } from 'react'
import type { LandmarkCategory } from '../data/types.ts'

// Símbolos propios (dibujados para Intramuros) de cada categoría de lugar.
// Cada uno ocupa un cuadro de -12 a 12 y se pinta en blanco sobre el círculo azul.

const W = '#ffffff'

const GLYPHS: Record<LandmarkCategory, ReactNode> = {
  // Iglesia: nave con techo a dos aguas, puerta y cruz.
  church: (
    <>
      <path d="M -7 9 V -1 L 0 -6 L 7 -1 V 9 Z" fill={W} />
      <path d="M 0 -6 V -11 M -2.5 -9 H 2.5" stroke={W} strokeWidth={1.8} strokeLinecap="round" />
      <path d="M -2 9 V 4 A 2 2 0 0 1 2 4 V 9 Z" fill="currentColor" />
    </>
  ),
  // Colegio: birrete.
  school: (
    <>
      <path d="M -11 -2 L 0 -7 L 11 -2 L 0 3 Z" fill={W} />
      <path d="M -6 1 V 6 C -3 8.5 3 8.5 6 6 V 1 L 0 4 Z" fill={W} />
      <path d="M 9 -1 V 6" stroke={W} strokeWidth={1.5} strokeLinecap="round" />
    </>
  ),
  // Plaza: árbol.
  square: (
    <>
      <circle cx={0} cy={-3} r={7} fill={W} />
      <path d="M 0 2 V 10 M -4 10 H 4" stroke={W} strokeWidth={2.2} strokeLinecap="round" />
    </>
  ),
  // Comercio: bolsa de compras.
  shop: (
    <>
      <path d="M -8 -3 H 8 L 7 10 H -7 Z" fill={W} />
      <path d="M -4 -3 V -6 A 4 4 0 0 1 4 -6 V -3" fill="none" stroke={W} strokeWidth={1.8} />
    </>
  ),
  // Servicio: maletín.
  service: (
    <>
      <rect x={-9} y={-4} width={18} height={13} rx={2} fill={W} />
      <path d="M -4 -4 V -7 H 4 V -4" fill="none" stroke={W} strokeWidth={1.8} />
      <path d="M -9 2 H 9" stroke="currentColor" strokeWidth={1.4} />
    </>
  ),
  // Cultura: máscara de teatro.
  culture: (
    <>
      <path d="M -8 -8 H 8 V 0 A 8 9 0 0 1 -8 0 Z" fill={W} />
      <circle cx={-3.5} cy={-3} r={1.6} fill="currentColor" />
      <circle cx={3.5} cy={-3} r={1.6} fill="currentColor" />
      <path d="M -3.5 2.5 Q 0 5.5 3.5 2.5" fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinecap="round" />
    </>
  ),
  // Gobierno: edificio con columnas.
  government: (
    <>
      <path d="M -10 -3 L 0 -10 L 10 -3 Z" fill={W} />
      <path d="M -6.5 -1 V 6 M -2.2 -1 V 6 M 2.2 -1 V 6 M 6.5 -1 V 6" stroke={W} strokeWidth={2} />
      <rect x={-10} y={7} width={20} height={2.5} fill={W} />
    </>
  ),
  // Salud: cruz.
  health: <path d="M -3 -10 H 3 V -3 H 10 V 3 H 3 V 10 H -3 V 3 H -10 V -3 H -3 Z" fill={W} />,
  // Deporte: trofeo.
  sport: (
    <>
      <path d="M -6 -9 H 6 V -3 A 6 6 0 0 1 -6 -3 Z" fill={W} />
      <path d="M -6 -7 H -9 A 3.5 3.5 0 0 0 -5 -1 M 6 -7 H 9 A 3.5 3.5 0 0 1 5 -1" fill="none" stroke={W} strokeWidth={1.6} />
      <path d="M 0 3 V 7 M -4.5 9 H 4.5" stroke={W} strokeWidth={2.2} strokeLinecap="round" />
    </>
  ),
}

interface CategoryIconProps {
  category: LandmarkCategory
  x: number
  y: number
  /** Radio del círculo en píxeles. */
  radius: number
  color: string
}

/** Ícono circular azul marino con el símbolo blanco de su categoría. */
export function CategoryIcon({ category, x, y, radius, color }: CategoryIconProps) {
  const k = (radius * 0.62) / 12
  return (
    <g transform={`translate(${x} ${y})`} style={{ color }}>
      <circle r={radius + 1.5} fill="#ffffff" />
      <circle r={radius} fill={color} />
      <g transform={`scale(${k})`}>{GLYPHS[category]}</g>
    </g>
  )
}
