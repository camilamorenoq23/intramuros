import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as data from '../../data/index.ts'
import type { CityMapModel, Pt } from '../../logic/cityMap.ts'
import type { MapTarget } from '../../logic/explore.ts'
import { pickBlock, pickCorner, pickStreet } from '../../logic/hitTest.ts'
import { fitView, fromScreen, toScreen, type MapView, type ViewLimits } from '../../logic/mapView.ts'
import { perspectiveRotation, type PerspectiveId } from '../../logic/perspective.ts'
import { quizMapView, quizReserved } from '../../logic/quizMap.ts'
import MapCanvas, { type MapCanvasApi } from '../MapCanvas.tsx'
import type { ScreenRect } from '../mapOverlay.tsx'
import { MAP_STYLE } from '../mapStyle.ts'
import { Mark } from './Mark.tsx'

// Mapa de las preguntas (Fase 3). Es el mismo mapa de Explorar, con estas diferencias:
// - la perspectiva la decide la pregunta (siempre una entrada);
// - los nombres de las calles y los íconos se pueden esconder (para no regalar la respuesta);
// - un toque no abre un panel: le avisa a la pregunta qué se tocó, y solo cuenta la clase
//   de cosa que pide (esquina, calle o manzana);
// - puede resaltar varias cosas a la vez (la respuesta) y marcar con ✗ dónde tocaste mal;
// - se ven todas las portadas; las que importan (focusEntries) llevan nombre y se resaltan,
//   y las demás se atenúan sin nombre. Sin focusEntries, todas llevan nombre.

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
  /** Lo que la persona tocó (todavía sin comprobar). */
  selection: MapTarget | null
  /** Lo que se resalta (al responder, la respuesta; en Ubícalo fácil, la calle). */
  highlights?: MapTarget[]
  /** Dónde tocó la persona si se equivocó (se marca con una ✗ roja). */
  missedAt?: Pt | null
  /** Portadas (y accesos) que importan: llevan nombre y se resaltan; las demás se atenúan. */
  focusEntries?: string[]
  /** Qué se puede tocar; sin esto, tocar no hace nada. */
  accept?: 'corner' | 'street' | 'block'
  onTap?: (target: MapTarget, at: Pt) => void
  /** ¿Se ven los accesos a la Av. España? (En las preguntas no; en las lecciones, sí.) */
  accesses?: boolean
  /** ¿Se ven los puntos de referencia? (En Practicar difícil, no; en las lecciones, siempre.) */
  references?: boolean
  /** ¿Las flechas se animan, como autos que avanzan? (Solo en la lección de los sentidos.) */
  traffic?: boolean
  /** En la compu: la pestaña del panel está en el borde izquierdo del mapa (ahí no van nombres). */
  leftTab?: boolean
}

function QuizMap({ model, perspective, names, places, onlyNames, selection, highlights, missedAt, focusEntries, accept, onTap, accesses = false, references = true, traffic = false, leftTab = false }: QuizMapProps) {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<MapCanvasApi>(null)
  const [view, setView] = useState<MapView | null>(null)
  // ¿La persona movió el mapa? Entonces, si cambia el tamaño (se pliega o se abre el panel),
  // se respeta lo que miraba en vez de volver a encuadrar todo.
  const moved = useRef(false)
  const rotation = perspectiveRotation(perspective, model)
  const focusKey = focusEntries ? focusEntries.join() : null
  const focus = useMemo(() => (focusKey === null ? undefined : new Set(focusKey ? focusKey.split(',') : [])), [focusKey])

  // Mide el espacio y encuadra el óvalo completo con la perspectiva de la pregunta.
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => {
      const [w, h] = [el.clientWidth, el.clientHeight]
      setView((v) => {
        if (v && v.rotationDeg === rotation && (moved.current || (v.width === w && v.height === h))) return v.width === w && v.height === h ? v : { ...v, width: w, height: h }
        moved.current = false
        return quizMapView(model, rotation, w, h, accesses, focus, leftTab)
      })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [model, rotation, accesses, focus, leftTab])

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

  const reserved: ScreenRect[] = useMemo(() => quizReserved(W, H, leftTab), [W, H, leftTab])
  const free: ScreenRect = useMemo(() => ({ x: 0, y: 0, width: W, height: H }), [W, H])
  const only = useMemo(() => (onlyNames ? new Set(onlyNames) : undefined), [onlyNames])

  // Qué se tocó, según lo que pide la pregunta. Se recuerda también el punto (para la ✗).
  const tapPoint = useRef<Pt | null>(null)
  const pickTap = (v: MapView, at: Pt): MapTarget | null => {
    tapPoint.current = fromScreen(v, at)
    if (accept === 'corner') return pickCorner(model, v, at)
    if (accept === 'street') return pickStreet(model, v, at)
    if (accept === 'block') return pickBlock(model, v, at)
    return null
  }

  return (
    <div ref={box} className="relative h-full w-full overflow-hidden" style={{ background: MAP_STYLE.background }}>
      {view && limits && (
        <MapCanvas
          model={model} streets={data.streets} view={view} limits={limits}
          layers={{ names, arrows: true, places, buildings: true, context: true, references, traffic }}
          ghost={false} revealed={NONE} onlyNames={only} highlights={highlights} portalFocus={focus} accesses={accesses}
          selection={selection} reserved={reserved} free={free} apiRef={canvas}
          pickTap={pickTap}
          onCommit={(next) => {
            moved.current = true
            setView(next)
          }}
          onTap={(t) => t && tapPoint.current && onTap?.(t, tapPoint.current)}
          onReveal={() => {}}
          onDoubleTap={() => {}}
          onCompass={() => {
            moved.current = false
            setView(quizMapView(model, rotation, W, H, accesses, focus, leftTab))
          }}
        />
      )}
      {view && missedAt && (() => {
        // La marca se ubica con la cámara asentada; mientras arrastras el mapa, espera a que sueltes.
        const s = toScreen(view, missedAt)
        return (
          <span
            className="pointer-events-none absolute z-10 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-rose-600 text-white shadow"
            style={{ left: s.x, top: s.y }} role="img" aria-label="Donde tocaste"
          >
            <Mark ok={false} />
          </span>
        )
      })()}
      <p className="absolute bottom-1 right-1 z-10 rounded bg-white/85 px-1.5 py-0.5 text-[10px] text-muted">
        © <a href="https://www.openstreetmap.org/copyright" className="underline">OpenStreetMap</a> contributors
      </p>
    </div>
  )
}

export default QuizMap
