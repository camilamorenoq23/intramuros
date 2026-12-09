import { useRef, type CSSProperties, type ReactNode } from 'react'
import { TAB_HEIGHT, TAB_WIDTH } from '../logic/exploreLayout.ts'

// Piezas del panel plegable (Ajustes 2, Paso 2), iguales en Explorar, las lecciones y las preguntas,
// como en Google Maps:
// - en la compu, una PESTAÑA grande con flecha, pegada al borde derecho del panel y a media altura;
//   con el panel plegado, queda en el borde izquierdo del mapa;
// - en el celular, el panel de abajo tiene 3 alturas (mínima, media y completa) y una MANIJA:
//   al tocarla cambia de altura (también se puede deslizar hacia arriba o hacia abajo).

export const SHEET_LEVELS = ['mínima', 'media', 'completa'] as const

/** Pestaña para plegar o abrir el panel de la compu. */
export function PanelTab({ open, onToggle, className = '', style }: { open: boolean; onToggle: () => void; className?: string; style?: CSSProperties }) {
  const label = open ? 'Plegar el panel' : 'Abrir el panel'
  return (
    <button
      type="button" data-ui onClick={onToggle} aria-label={label} title={label} aria-expanded={open}
      className={`flex items-center justify-center rounded-r-card border border-l-0 border-line bg-white text-ink shadow-[3px_2px_8px_rgba(0,0,0,0.14)] hover:bg-ground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wall ${className}`}
      style={{ width: TAB_WIDTH, height: TAB_HEIGHT, ...style }}
    >
      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={open ? 'M15 5 8 12l7 7' : 'M9 5l7 7-7 7'} />
      </svg>
    </button>
  )
}

/** Texto para lectores de pantalla: qué hace la manija y en qué altura está el panel. */
export const gripLabel = (index: number) => `Cambiar la altura del panel (ahora: ${SHEET_LEVELS[index] ?? 'media'})`

/** La raya de la manija (más grande que antes, para que se vea y se toque fácil). */
export function GripBar() {
  return <span aria-hidden="true" className="h-1.5 w-14 rounded-full bg-line-strong" />
}

/**
 * Panel de abajo del celular para las lecciones y las preguntas: ocupa su lugar debajo del
 * mapa (no lo tapa), y el mapa se reencuadra en lo que queda. 3 alturas: mínima (la manija,
 * el comienzo del texto y el botón), media y completa.
 */
export function SplitSheet({ index, onIndexChange, minHeight, label, children, footer }: {
  index: number
  onIndexChange: (index: number) => void
  /** Alto de la altura mínima (px). */
  minHeight: number
  label: string
  children: ReactNode
  /** Lo que queda siempre a la vista abajo (el botón principal). */
  footer?: ReactNode
}) {
  const start = useRef<number | null>(null)
  const swiped = useRef(false)
  const count = SHEET_LEVELS.length
  const heights = [`${minHeight}px`, '52%', '88%']
  return (
    <section
      aria-label={label}
      className="relative z-10 flex shrink-0 flex-col rounded-t-sheet border-t border-line bg-white shadow-[0_-4px_12px_rgba(0,0,0,0.08)]"
      style={{ height: heights[index] }}
    >
      <div
        role="button" tabIndex={0} aria-label={gripLabel(index)}
        onPointerDown={(e) => {
          start.current = e.clientY
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerUp={(e) => {
          const dy = e.clientY - (start.current ?? e.clientY)
          start.current = null
          // Deslizar hacia arriba sube una altura; hacia abajo, baja una (el toque lo maneja onClick).
          swiped.current = Math.abs(dy) > 24
          if (dy < -24) onIndexChange(Math.min(count - 1, index + 1))
          else if (dy > 24) onIndexChange(Math.max(0, index - 1))
        }}
        onClick={() => {
          if (swiped.current) swiped.current = false
          else onIndexChange((index + 1) % count)
        }}
        onPointerCancel={() => (start.current = null)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            onIndexChange((index + 1) % count)
          }
        }}
        className="flex shrink-0 cursor-pointer touch-none justify-center pb-2 pt-3"
      >
        <GripBar />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      {footer}
    </section>
  )
}

/**
 * Panel de la compu para las lecciones y las preguntas: una columna a la izquierda del mapa.
 * Al plegarlo, el mapa usa todo el ancho y la pestaña queda en su borde izquierdo.
 */
export function SideColumn({ open, onToggle, width, label, children }: {
  open: boolean
  onToggle: () => void
  width: number
  label: string
  children: ReactNode
}) {
  return (
    <section aria-label={label} className={`relative z-10 shrink-0 bg-white ${open ? 'border-r border-line' : ''}`} style={{ width: open ? width : 0 }}>
      <div className="h-full overflow-hidden" inert={!open}>
        <div className="flex h-full flex-col" style={{ width }}>{children}</div>
      </div>
      <PanelTab open={open} onToggle={onToggle} className="absolute left-full top-1/2 -translate-y-1/2" />
    </section>
  )
}
