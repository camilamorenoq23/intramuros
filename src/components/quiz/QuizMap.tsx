import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as data from '../../data/index.ts'
import type { CityMapModel } from '../../logic/cityMap.ts'
import type { MapTarget } from '../../logic/explore.ts'
import { fitView, toScreen, type MapView, type ViewLimits } from '../../logic/mapView.ts'
import { perspectiveRotation, type PerspectiveId } from '../../logic/perspective.ts'
import MapCanvas, { type MapCanvasApi } from '../MapCanvas.tsx'
import type { ScreenRect } from '../mapOverlay.tsx'
import { Mark } from './Mark.tsx'

// Mapa de las preguntas (Fase 3). Es el mismo mapa de Explorar, con tres diferencias:
// - la perspectiva la decide la pregunta (no se cambia desde aquí);
// - los nombres de las calles se pueden esconder (para no regalar la respuesta);
// - un toque no abre un panel: avisa a la pregunta qué se tocó.
// Puede mostrar SOLO algunos nombres (por ejemplo, las calles de una Escalera ya respondida).

const NONE: ReadonlySet<string> = new Set()

interface QuizMapProps {
  model: CityMapModel
  perspective: PerspectiveId
  /** ¿Se ven los nombres de las calles? */
  names: boolean
  /** ¿Se ven los íconos de los lugares? */
  places: boolean
  /** Si viene, solo se ven los nombres de estas calles. */
  onlyNames?: string[]
  /** Lo resaltado (lo que la persona tocó o, al responder, la respuesta correcta). */
  selection: MapTarget | null
  /** Lo que la persona tocó y estaba mal: se marca con una ✗ roja. */
  missed?: MapTarget | null
  /** Zonas tapadas por la tarjeta de la pregunta (ahí no van nombres). */
  covered?: ScreenRect[]
  onTap?: (target: MapTarget | null) => void
}

function QuizMap({ model, perspective, names, places, onlyNames, selection, missed, covered = [], onTap }: QuizMapProps) {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<MapCanvasApi>(null)
  const [view, setView] = useState<MapView | null>(null)
  const rotation = perspectiveRotation(perspective, model)

  // Mide el espacio y encuadra el óvalo completo con la perspectiva de la pregunta.
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => {
      const [w, h] = [el.clientWidth, el.clientHeight]
      setView((v) => (v && v.width === w && v.height === h ? v : fitView(model.ovalExtent, rotation, w, h, 12)))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [model, rotation])

  const W = view?.width ?? 0
  const H = view?.height ?? 0
  // Hasta dónde se puede alejar y mover (igual que en Explorar).
  const limits: ViewLimits | null = useMemo(() => {
    if (!W || !H) return null
    const xs = model.extent.map((p) => p.x)
    const ys = model.extent.map((p) => p.y)
    return {
      minScale: fitView(model.ovalExtent, 0, W, H, 0).scale * 0.6,
      maxScale: 8,
      box: { minX: Math.min(...xs) - 150, maxX: Math.max(...xs) + 150, minY: Math.min(...ys) - 150, maxY: Math.max(...ys) + 150 },
    }
  }, [model, W, H])

  const reserved: ScreenRect[] = useMemo(
    () => [{ x: W - 60, y: 0, width: 60, height: 60 }, { x: W - 200, y: H - 22, width: 200, height: 22 }, ...covered],
    [W, H, covered],
  )
  const free: ScreenRect = useMemo(() => ({ x: 0, y: 0, width: W, height: H }), [W, H])
  const missedAt =
    missed?.kind === 'corner' ? model.corners.find((c) => c.id === missed.id)?.at
    : missed?.kind === 'landmark' ? model.landmarks.find((l) => l.id === missed.id)?.at
    : undefined
  const only = useMemo(() => (onlyNames ? new Set(onlyNames) : undefined), [onlyNames])

  return (
    <div ref={box} className="relative h-full w-full overflow-hidden bg-[#f4ecdf]">
      {view && limits && (
        <MapCanvas
          model={model} streets={data.streets} view={view} limits={limits}
          layers={{ names, arrows: true, places, buildings: true, context: true, traffic: false }}
          ghost={false} revealed={NONE} onlyNames={only}
          selection={selection} reserved={reserved} free={free} apiRef={canvas}
          onCommit={(next) => setView(next)}
          onTap={(t) => onTap?.(t)}
          onReveal={() => {}}
          onDoubleTap={() => {}}
          onCompass={() => setView(fitView(model.ovalExtent, rotation, W, H, 12))}
        />
      )}
      {view && missedAt && (() => {
        // (Maqueta: la marca se ubica con la cámara asentada; mientras se arrastra no la sigue.)
        const s = toScreen(view, missedAt)
        return (
          <span
            className="pointer-events-none absolute z-10 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-rose-600 text-white shadow"
            style={{ left: s.x, top: s.y }} role="img" aria-label="Tu respuesta"
          >
            <Mark ok={false} />
          </span>
        )
      })()}
      <p className="absolute bottom-1 right-1 z-10 rounded bg-white/85 px-1.5 py-0.5 text-[10px] text-stone-600">
        © <a href="https://www.openstreetmap.org/copyright" className="underline">OpenStreetMap</a> contributors
      </p>
    </div>
  )
}

export default QuizMap
