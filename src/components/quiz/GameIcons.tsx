import type { ReactElement } from 'react'
import type { QuestionType } from '../../logic/questions/types.ts'
import { THEME_COLORS as C } from '../identity/theme.ts'

// Íconos de los tipos de juego de "Practicar" (Ajustes, Paso 4), en el estilo A
// "Ciudad amurallada": trazo color muralla, detalles en almagre y ocre, sobre una
// baldosa clara. Cada ícono tiene una parte que se mueve un instante al elegirlo
// (clases "game-anim-*" en src/index.css; quien pide "menos movimiento" no la ve).

const STROKE = { fill: 'none', stroke: C.wall, strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

function Escalera() {
  // Peldaños: suben uno tras otro.
  return (
    <>
      <path d="M6 30h7" {...STROKE} className="game-anim-step" style={{ animationDelay: '0ms' }} />
      <path d="M13 30v-6h7" {...STROKE} className="game-anim-step" style={{ animationDelay: '80ms' }} />
      <path d="M20 24v-6h7" {...STROKE} className="game-anim-step" style={{ animationDelay: '160ms' }} />
      <path d="M27 18v-6h7" {...STROKE} stroke={C.almagre} className="game-anim-step" style={{ animationDelay: '240ms' }} />
    </>
  )
}

function Cruces() {
  // Dos calles que se cruzan y la esquina marcada.
  return (
    <>
      <path d="M20 5v30M5 20h30" {...STROKE} strokeWidth={5} stroke={C.line} />
      <path d="M20 5v30M5 20h30" {...STROKE} />
      <circle cx={20} cy={20} r={4.2} fill={C.ochre} stroke={C.wall} strokeWidth={1.8} className="game-anim-pulse" />
    </>
  )
}

function Flechas() {
  // Señal de un solo sentido: la flecha avanza.
  return (
    <>
      <rect x={4} y={13} width={32} height={14} rx={2.5} fill={C.wall} />
      <g className="game-anim-slide">
        <path d="M9 20h18" fill="none" stroke="#ffffff" strokeWidth={2.4} strokeLinecap="round" />
        <path d="M23 15.5 29.5 20 23 24.5Z" fill="#ffffff" />
      </g>
    </>
  )
}

function QuienSoy() {
  // Signo de pregunta dentro de una placa: se balancea.
  return (
    <g className="game-anim-wobble">
      <rect x={8} y={6} width={24} height={28} rx={4} {...STROKE} />
      <path d="M15.5 15.5a4.5 4.5 0 1 1 6.2 4.2c-1.1.5-1.7 1.4-1.7 2.6v1.2" {...STROKE} stroke={C.almagre} />
      <circle cx={20} cy={28} r={1.6} fill={C.almagre} />
    </g>
  )
}

function VerdaderoFalso() {
  // ✓ y ✗: se dibujan.
  return (
    <>
      <path d="M5 21l5 5 9-11" {...STROKE} stroke="#2e6b3f" strokeWidth={2.8} className="game-anim-draw" />
      <path d="M24 14l11 11M35 14 24 25" {...STROKE} stroke={C.almagre} strokeWidth={2.8} className="game-anim-draw" style={{ animationDelay: '120ms' }} />
    </>
  )
}

function Detective() {
  // Lupa sobre una esquina: busca.
  return (
    <>
      <path d="M4 12h20M12 4v20" fill="none" stroke={C.line} strokeWidth={3} strokeLinecap="round" />
      <g className="game-anim-search">
        <circle cx={17} cy={17} r={8} {...STROKE} fill="#ffffff" fillOpacity={0.6} />
        <path d="M23 23l9 9" {...STROKE} strokeWidth={3.4} />
        <circle cx={17} cy={17} r={2} fill={C.almagre} />
      </g>
    </>
  )
}

function Brujula() {
  // Brújula: la aguja da una vuelta.
  return (
    <>
      <circle cx={20} cy={20} r={14} {...STROKE} />
      <g className="game-anim-spin">
        <path d="M20 9 24 20h-8Z" fill={C.almagre} />
        <path d="M20 31 16 20h8Z" fill={C.wall} />
      </g>
      <circle cx={20} cy={20} r={1.6} fill="#ffffff" />
    </>
  )
}

function Ubicalo() {
  // Pin que cae sobre el mapa.
  return (
    <>
      <path d="M6 33c4-2 8-2 14 0s10 2 14 0" {...STROKE} stroke={C.line} strokeWidth={3} />
      <g className="game-anim-drop">
        <path d="M20 31s-9-8.5-9-15a9 9 0 0 1 18 0c0 6.5-9 15-9 15Z" fill={C.almagre} stroke={C.wall} strokeWidth={1.8} strokeLinejoin="round" />
        <circle cx={20} cy={16} r={3.4} fill="#ffffff" />
      </g>
    </>
  )
}

function Foto() {
  // Una foto: el marco, una fachada con su arco y el sol; el sol destella (como un flash).
  return (
    <>
      <rect x={5} y={8} width={30} height={24} rx={3} {...STROKE} />
      <path d="M11 28v-9l6-5 6 5v9" {...STROKE} />
      <path d="M15 28v-4a2 2 0 0 1 4 0v4" fill={C.almagre} stroke={C.wall} strokeWidth={1.6} strokeLinejoin="round" />
      <path d="M8 28h24" {...STROKE} stroke={C.line} />
      <circle cx={28.5} cy={14.5} r={2.8} fill={C.ochre} stroke={C.wall} strokeWidth={1.6} className="game-anim-pulse" />
    </>
  )
}

function Mezcla() {
  // Ronda mezclada: cuatro baldosas que se acomodan.
  return (
    <g className="game-anim-wobble">
      <rect x={6} y={6} width={12} height={12} rx={2.5} fill={C.wall} />
      <rect x={22} y={6} width={12} height={12} rx={2.5} fill={C.almagre} />
      <rect x={6} y={22} width={12} height={12} rx={2.5} fill={C.ochre} />
      <rect x={22} y={22} width={12} height={12} rx={2.5} {...STROKE} />
    </g>
  )
}

const ICONS: Record<QuestionType | 'mezcla', () => ReactElement> = {
  escalera: Escalera,
  cruces: Cruces,
  flechas: Flechas,
  'quien-soy': QuienSoy,
  'verdadero-falso': VerdaderoFalso,
  detective: Detective,
  brujula: Brujula,
  ubicalo: Ubicalo,
  foto: Foto,
  mezcla: Mezcla,
}

/**
 * Ícono de un tipo de juego en su baldosa. Cuando "play" cambia, la animación
 * vuelve a empezar (se usa como "key").
 */
export function GameIcon({ type, size = 44, play = 0 }: { type: QuestionType | 'mezcla'; size?: number; play?: number }) {
  const Icon = ICONS[type]
  return (
    <svg
      key={play} width={size} height={size} viewBox="0 0 40 40" aria-hidden="true"
      className={`shrink-0 rounded-card ${play ? 'game-anim' : ''}`}
      style={{ background: C.ground, boxShadow: `inset 0 0 0 1.5px ${C.line}` }}
    >
      <Icon />
    </svg>
  )
}
