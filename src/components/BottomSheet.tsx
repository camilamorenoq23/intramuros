import { useRef, useState, type MouseEvent, type ReactNode, type PointerEvent } from 'react'
import { GripBar, gripLabel } from './PanelParts.tsx'

// Panel inferior arrastrable (celular). Tiene varias alturas fijas ("paradas"),
// de menor a mayor; por ejemplo: asomado, a media altura y abierto.
// Se arrastra con el dedo desde la manija; al soltar, va a la parada más cercana.
// Un toque sin arrastrar lo lleva a la siguiente parada (y de la última, a la primera).
//
// Por rendimiento, el panel siempre mide lo de la parada más alta y solo se
// DESPLAZA hacia abajo (transform): el navegador no recalcula el diseño al moverlo.

interface BottomSheetProps {
  /** Alturas visibles posibles, en px, de menor a mayor. */
  snaps: number[]
  index: number
  onIndexChange: (index: number) => void
  /** Lo que se ve siempre arriba (aunque el panel esté asomado). */
  header: ReactNode
  children: ReactNode
}

function BottomSheet({ snaps, index, onIndexChange, header, children }: BottomSheetProps) {
  const drag = useRef<{ startY: number; startOffset: number; moved: boolean } | null>(null)
  // Después de arrastrar, el navegador igual manda un "click": ese no cuenta como toque.
  const dragged = useRef(false)
  const [dragOffset, setDragOffset] = useState<number | null>(null)
  const full = snaps.at(-1)!
  const offsetOf = (i: number) => full - snaps[i]
  const offset = dragOffset ?? offsetOf(index)

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    // Los botones de la cabecera funcionan normal (no arrastran el panel).
    if ((e.target as Element).closest('button, input, a, label, select')) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { startY: e.clientY, startOffset: offset, moved: false }
  }
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d) return
    const dy = e.clientY - d.startY
    if (Math.abs(dy) > 4) d.moved = true
    if (d.moved) setDragOffset(Math.min(offsetOf(0), Math.max(0, d.startOffset + dy)))
  }
  const onUp = () => {
    const d = drag.current
    drag.current = null
    if (!d) return
    // Un toque sin arrastrar lo maneja onClick (así también funciona con un click "de mentira").
    if (d.moved) {
      dragged.current = true
      const nearest = snaps.reduce((best, _, i) => (Math.abs(offsetOf(i) - offset) < Math.abs(offsetOf(best) - offset) ? i : best), 0)
      onIndexChange(nearest)
    }
    setDragOffset(null)
  }
  const onClick = (e: MouseEvent<HTMLDivElement>) => {
    if (dragged.current) {
      dragged.current = false
      return
    }
    if ((e.target as Element).closest('button, input, a, label, select')) return
    onIndexChange((index + 1) % snaps.length)
  }

  return (
    <section
      data-ui
      className="absolute inset-x-0 bottom-0 z-[25] flex flex-col rounded-t-sheet border-t border-line bg-white shadow-[0_-4px_16px_rgba(0,0,0,0.12)] motion-reduce:transition-none"
      style={{
        height: full,
        transform: `translateY(${offset}px)`,
        transition: dragOffset === null ? 'transform 220ms ease-out' : 'none',
      }}
    >
      <div
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onClick={onClick}
        className="shrink-0 cursor-grab touch-none px-4 active:cursor-grabbing"
      >
        <div
          role="button" tabIndex={0} aria-label={gripLabel(index)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              onIndexChange((index + 1) % snaps.length)
            }
          }}
          className="flex justify-center pb-2 pt-3"
        >
          <GripBar />
        </div>
        {header}
      </div>
      <div className={`min-h-0 flex-1 px-4 pb-4 ${index > 0 ? 'overflow-y-auto' : 'overflow-hidden'}`}>{children}</div>
    </section>
  )
}

export default BottomSheet
