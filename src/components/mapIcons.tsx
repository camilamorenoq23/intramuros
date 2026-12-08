import type { ReactNode } from 'react'
import type { GlyphId } from './glyphs.ts'
import { MAP_STYLE } from './mapStyle.ts'

// Símbolos propios (dibujados para Intramuros). Cada lugar tiene el suyo: el
// símbolo es una PISTA DE MEMORIA (Bomberos = llama, Hotel = cama...).
// Cada símbolo ocupa un cuadro de -12 a 12 y se pinta en blanco sobre el círculo
// azul marino; los detalles oscuros usan "currentColor" (el azul del círculo).

const W = '#ffffff'
const C = 'currentColor'

const GLYPHS: Record<GlyphId, ReactNode> = {
  // Iglesia: nave con techo a dos aguas, puerta y cruz.
  church: (
    <>
      <path d="M -7 9 V -1 L 0 -6 L 7 -1 V 9 Z" fill={W} />
      <path d="M 0 -6 V -11 M -2.5 -9 H 2.5" stroke={W} strokeWidth={1.8} strokeLinecap="round" />
      <path d="M -2 9 V 4 A 2 2 0 0 1 2 4 V 9 Z" fill={C} />
    </>
  ),
  // Catedral: dos torres con cruz y nave al medio.
  cathedral: (
    <>
      <path d="M -10 10 V -4 L -7.5 -8 L -5 -4 V 10 Z M 5 10 V -4 L 7.5 -8 L 10 -4 V 10 Z" fill={W} />
      <path d="M -5 10 V -1 L 0 -5 L 5 -1 V 10 Z" fill={W} />
      <path d="M -7.5 -8 V -11.5 M -9 -10 H -6 M 7.5 -8 V -11.5 M 6 -10 H 9" stroke={W} strokeWidth={1.4} strokeLinecap="round" />
      <path d="M -2 10 V 5 A 2 2 0 0 1 2 5 V 10 Z" fill={C} />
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
  // Árbol (plazuela).
  tree: (
    <>
      <circle cx={0} cy={-3} r={7} fill={W} />
      <path d="M 0 2 V 10 M -4 10 H 4" stroke={W} strokeWidth={2.2} strokeLinecap="round" />
    </>
  ),
  // Monumento: figura con alas sobre una columna y su pedestal (Monumento a la Libertad).
  monument: (
    <>
      <path d="M -8 11 H 8 L 6 7 H -6 Z" fill={W} />
      <rect x={-4.5} y={2} width={9} height={5} fill={W} />
      <rect x={-1.6} y={-5} width={3.2} height={7} fill={W} />
      <circle cx={0} cy={-8.5} r={2} fill={W} />
      <path d="M -7 -10 Q -3.5 -6 0 -7 Q 3.5 -6 7 -10 Q 4 -4 0 -5 Q -4 -4 -7 -10 Z" fill={W} />
    </>
  ),
  // Bolsa de compras (tiendas).
  bag: (
    <>
      <path d="M -8 -3 H 8 L 7 10 H -7 Z" fill={W} />
      <path d="M -4 -3 V -6 A 4 4 0 0 1 4 -6 V -3" fill="none" stroke={W} strokeWidth={1.8} />
    </>
  ),
  // Carrito de supermercado.
  cart: (
    <>
      <path d="M -11 -8 H -7.5 L -4.5 5 H 8" fill="none" stroke={W} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      <path d="M -6.5 -5 H 10 L 8 3 H -4.8 Z" fill={W} />
      <circle cx={-3} cy={8.5} r={2} fill={W} />
      <circle cx={6.5} cy={8.5} r={2} fill={W} />
    </>
  ),
  // Llama (Bomberos).
  flame: (
    <>
      <path d="M 0 -11 C 3 -6 8 -3 8 3 A 8 8 0 0 1 -8 3 C -8 -1 -5 -3 -4 -7 C -3 -4 -2 -3 -1 -2 C -1 -5 -1 -8 0 -11 Z" fill={W} />
      <path d="M 0 0 C 2 2.5 3.2 4 3.2 6 A 3.2 3.2 0 0 1 -3.2 6 C -3.2 4 -1.5 2.5 0 0 Z" fill={C} />
    </>
  ),
  // Cama (Hotel).
  bed: (
    <>
      <path d="M -11 -7 H -8.5 V 1 H 11 V 9 H 8.5 V 6 H -8.5 V 9 H -11 Z" fill={W} />
      <rect x={-7} y={-3} width={5.5} height={3.2} rx={1.4} fill={W} />
      <path d="M -0.5 -3 H 9 A 2 2 0 0 1 11 -1 V 0 H -0.5 Z" fill={W} />
    </>
  ),
  // Banco: edificio con columnas.
  bank: (
    <>
      <path d="M -10 -3 L 0 -10 L 10 -3 Z" fill={W} />
      <path d="M -6.5 -1 V 6 M -2.2 -1 V 6 M 2.2 -1 V 6 M 6.5 -1 V 6" stroke={W} strokeWidth={2} />
      <rect x={-10} y={7} width={20} height={2.5} fill={W} />
    </>
  ),
  // Sobre (Serpost).
  envelope: (
    <>
      <rect x={-10} y={-7} width={20} height={14} rx={1.5} fill={W} />
      <path d="M -10 -6 L 0 2 L 10 -6" fill="none" stroke={C} strokeWidth={1.6} strokeLinejoin="round" />
    </>
  ),
  // Rayo (Hidrandina).
  bolt: <path d="M 2 -11 L -7 2 H -1 L -3 11 L 7 -3 H 1 Z" fill={W} />,
  // Claqueta de cine (Cineplanet).
  clapper: (
    <>
      <rect x={-10} y={-2} width={20} height={11} rx={1.2} fill={W} />
      <path d="M -10.5 -3.5 L 9 -9 L 10 -5.6 L -9.5 -0.2 Z" fill={W} />
      <path d="M -6 -4.6 L -3.4 -1.6 M -1 -6 L 1.6 -3 M 4 -7.4 L 6.6 -4.4" stroke={C} strokeWidth={1.4} />
    </>
  ),
  // Máscaras de teatro (alegre y triste).
  masks: (
    <>
      <g transform="translate(-3.5 -2) rotate(-10)">
        <path d="M -6 -6 H 6 V 0 A 6 7 0 0 1 -6 0 Z" fill={W} />
        <circle cx={-2.5} cy={-2.5} r={1.2} fill={C} />
        <circle cx={2.5} cy={-2.5} r={1.2} fill={C} />
        <path d="M -2.6 1.5 Q 0 4 2.6 1.5" fill="none" stroke={C} strokeWidth={1.2} strokeLinecap="round" />
      </g>
      <g transform="translate(4 3) rotate(12)">
        <path d="M -6 -6 H 6 V 0 A 6 7 0 0 1 -6 0 Z" fill={W} stroke={C} strokeWidth={1.2} />
        <circle cx={-2.5} cy={-2.5} r={1.2} fill={C} />
        <circle cx={2.5} cy={-2.5} r={1.2} fill={C} />
        <path d="M -2.6 3 Q 0 0.6 2.6 3" fill="none" stroke={C} strokeWidth={1.2} strokeLinecap="round" />
      </g>
    </>
  ),
  // Osito de peluche (Museo del Juguete).
  teddy: (
    <>
      <circle cx={-6.5} cy={-6.5} r={3.4} fill={W} />
      <circle cx={6.5} cy={-6.5} r={3.4} fill={W} />
      <circle cx={0} cy={0.5} r={8.5} fill={W} />
      <circle cx={-6.5} cy={-6.5} r={1.4} fill={C} />
      <circle cx={6.5} cy={-6.5} r={1.4} fill={C} />
      <circle cx={-3} cy={-1.5} r={1.2} fill={C} />
      <circle cx={3} cy={-1.5} r={1.2} fill={C} />
      <ellipse cx={0} cy={3.5} rx={1.8} ry={1.3} fill={C} />
    </>
  ),
  // Puesto de mercado con toldo (Mercado Central).
  stall: (
    <>
      <path d="M -10 -5 L -8 -10 H 8 L 10 -5 Q 7.5 -1.5 5 -5 Q 2.5 -1.5 0 -5 Q -2.5 -1.5 -5 -5 Q -7.5 -1.5 -10 -5 Z" fill={W} />
      <path d="M -5 -10 L -5 -5 M 0 -10 V -5 M 5 -10 L 5 -5" stroke={C} strokeWidth={1.2} />
      <path d="M -8 -3 V 10 M 8 -3 V 10" stroke={W} strokeWidth={1.8} />
      <rect x={-10} y={3} width={20} height={3.5} fill={W} />
    </>
  ),
  // Polo (Walon).
  shirt: <path d="M -4 -9 L -10.5 -5 L -7.5 0.5 L -5 -1 V 9.5 H 5 V -1 L 7.5 0.5 L 10.5 -5 L 4 -9 Q 0 -5 -4 -9 Z" fill={W} />,
  // Hoja con texto (Copy Ventas).
  page: (
    <>
      <path d="M -7 -10 H 3 L 8 -5 V 10 H -7 Z" fill={W} />
      <path d="M 3 -10 V -5 H 8" fill="none" stroke={C} strokeWidth={1.2} />
      <path d="M -4 -2 H 5 M -4 2 H 5 M -4 6 H 2" stroke={C} strokeWidth={1.3} />
    </>
  ),
  // Sofá (Tiendas Boris).
  sofa: (
    <>
      <rect x={-8} y={-6} width={16} height={7} rx={2} fill={W} />
      <rect x={-11} y={-2} width={4} height={9} rx={1.5} fill={W} />
      <rect x={7} y={-2} width={4} height={9} rx={1.5} fill={W} />
      <rect x={-7} y={2} width={14} height={4} fill={W} />
      <path d="M -9 7 V 10 M 9 7 V 10" stroke={W} strokeWidth={1.8} />
    </>
  ),
  // Pan (Fito Pan).
  bread: (
    <>
      <path d="M -10.5 6 V 1 C -10.5 -7.5 10.5 -7.5 10.5 1 V 6 Z" fill={W} />
      <path d="M -5.5 -3 L -3.5 1 M -0.5 -4 L 1.5 0 M 4.5 -3 L 6.5 1" stroke={C} strokeWidth={1.5} strokeLinecap="round" />
    </>
  ),
  // Arena / coliseo visto desde arriba (Coliseo Inca).
  arena: (
    <>
      <ellipse cx={0} cy={0} rx={11} ry={7.5} fill={W} />
      <ellipse cx={0} cy={0} rx={6.5} ry={3.8} fill={C} />
      <ellipse cx={0} cy={0} rx={8.8} ry={5.7} fill="none" stroke={C} strokeWidth={0.9} />
    </>
  ),
  // Trofeo (Club Libertad).
  trophy: (
    <>
      <path d="M -6 -9 H 6 V -3 A 6 6 0 0 1 -6 -3 Z" fill={W} />
      <path d="M -6 -7 H -9 A 3.5 3.5 0 0 0 -5 -1 M 6 -7 H 9 A 3.5 3.5 0 0 1 5 -1" fill="none" stroke={W} strokeWidth={1.6} />
      <path d="M 0 3 V 7 M -4.5 9 H 4.5" stroke={W} strokeWidth={2.2} strokeLinecap="round" />
    </>
  ),
  // Cruz de salud (Hospital).
  health: <path d="M -3 -10 H 3 V -3 H 10 V 3 H 3 V 10 H -3 V 3 H -10 V -3 H -3 Z" fill={W} />,
  // Municipalidad: edificio con frontón, ventanas y bandera.
  townhall: (
    <>
      <path d="M -1 -12 V -5" stroke={W} strokeWidth={1.3} />
      <path d="M -1 -12 L 5 -10.5 L -1 -9 Z" fill={W} />
      <path d="M -11 -2 L 0 -6.5 L 11 -2 Z" fill={W} />
      <rect x={-9.5} y={-2} width={19} height={10} fill={W} />
      <path d="M -6 1 V 4 M -2 1 V 4 M 2 1 V 4 M 6 1 V 4" stroke={C} strokeWidth={1.6} />
      <rect x={-11} y={8} width={22} height={2.5} fill={W} />
    </>
  ),
  // Comprobante con borde de sierra (SUNAT).
  receipt: (
    <>
      <path d="M -7 -10 H 7 V 9 L 4.7 7 L 2.3 9 L 0 7 L -2.3 9 L -4.7 7 L -7 9 Z" fill={W} />
      <path d="M -4 -6 H 4 M -4 -2 H 4 M -4 2 H 1.5" stroke={C} strokeWidth={1.4} />
    </>
  ),
  // Tazón con palitos (Chifa).
  bowl: (
    <>
      <path d="M -11 0 H 11 A 11 9 0 0 1 -11 0 Z" fill={W} />
      <path d="M 1 -1.5 L 8 -11 M 4 -1.5 L 11 -9" stroke={W} strokeWidth={1.7} strokeLinecap="round" />
      <path d="M -6 -3 Q -7.5 -6 -6 -9 M -2.5 -3 Q -4 -6 -2.5 -9" fill="none" stroke={W} strokeWidth={1.2} strokeLinecap="round" />
    </>
  ),
  // Maletín (servicio genérico).
  briefcase: (
    <>
      <rect x={-9} y={-4} width={18} height={13} rx={2} fill={W} />
      <path d="M -4 -4 V -7 H 4 V -4" fill="none" stroke={W} strokeWidth={1.8} />
      <path d="M -9 2 H 9" stroke={C} strokeWidth={1.4} />
    </>
  ),
}


interface GlyphIconProps {
  glyph: GlyphId
  x: number
  y: number
  /** Radio del círculo en píxeles. */
  radius: number
}

/** Ícono circular azul marino con un símbolo blanco. */
export function GlyphIcon({ glyph, x, y, radius }: GlyphIconProps) {
  const k = (radius * 0.66) / 12
  return (
    <g transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`} style={{ color: MAP_STYLE.icon }}>
      <circle r={radius + 1.5} fill="#ffffff" />
      <circle r={radius} fill={MAP_STYLE.icon} />
      <g transform={`scale(${k.toFixed(3)})`}>{GLYPHS[glyph]}</g>
    </g>
  )
}

/** Ícono suelto (para la leyenda). */
export function GlyphBadge({ glyph, size = 22 }: { glyph: GlyphId; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="-14 -14 28 28" aria-hidden="true" className="shrink-0">
      <GlyphIcon glyph={glyph} x={0} y={0} radius={12} />
    </svg>
  )
}
