import { useRef, useState, type ReactNode, type PointerEvent } from 'react'

// Panel inferior arrastrable (celular). Tiene dos posiciones:
// - "asomado": solo se ve la manija y la primera fila (alto `peek`);
// - "abierto": sube hasta `openHeight`.
// Se arrastra con el dedo desde la manija; al soltar, se queda en la posición
// más cercana. Un toque sin arrastrar lo abre o lo cierra.
//
// Por rendimiento, el panel siempre mide `openHeight` y solo se DESPLAZA hacia
// abajo (transform), así el navegador no recalcula el diseño en cada movimiento.

interface BottomSheetProps {
  peek: number
  openHeight: number
  open: boolean
  onOpenChange: (open: boolean) => void
  children: ReactNode
}

function BottomSheet({ peek, openHeight, open, onOpenChange, children }: BottomSheetProps) {
  const drag = useRef<{ startY: number; startOffset: number; moved: boolean } | null>(null)
  const [dragOffset, setDragOffset] = useState<number | null>(null)
  const closedOffset = openHeight - peek
  const offset = dragOffset ?? (open ? 0 : closedOffset)

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { startY: e.clientY, startOffset: offset, moved: false }
  }
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d) return
    const dy = e.clientY - d.startY
    if (Math.abs(dy) > 4) d.moved = true
    if (d.moved) setDragOffset(Math.min(closedOffset, Math.max(0, d.startOffset + dy)))
  }
  const onUp = () => {
    const d = drag.current
    drag.current = null
    if (!d) return
    if (!d.moved) onOpenChange(!open)
    else onOpenChange(offset < closedOffset / 2)
    setDragOffset(null)
  }

  return (
    <section
      className="absolute inset-x-0 bottom-0 z-10 flex flex-col rounded-t-2xl border-t border-stone-300 bg-white shadow-[0_-4px_16px_rgba(0,0,0,0.12)]"
      style={{
        height: openHeight,
        transform: `translateY(${offset}px)`,
        transition: dragOffset === null ? 'transform 200ms ease-out' : 'none',
      }}
    >
      <div
        role="button" tabIndex={0} aria-expanded={open}
        aria-label={open ? 'Bajar el panel' : 'Subir el panel'}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            onOpenChange(!open)
          }
        }}
        className="flex shrink-0 cursor-grab touch-none justify-center pb-1 pt-2 active:cursor-grabbing"
      >
        <span className="h-1.5 w-10 rounded-full bg-stone-300" />
      </div>
      <div className={`min-h-0 flex-1 px-4 pb-3 ${open ? 'overflow-y-auto' : 'overflow-hidden'}`}>{children}</div>
    </section>
  )
}

export default BottomSheet
