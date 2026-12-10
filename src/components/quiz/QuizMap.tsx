import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
// Sin los accesos de solo Explorar (la Av. Moche): ver EXPLORE_ONLY_ACCESSES.
import { guidedData as data } from '../../logic/appModel.ts'
import type { CityMapModel, Pt } from '../../logic/cityMap.ts'
import type { MapTarget } from '../../logic/explore.ts'
import { pickBlock, pickCorner, pickStreet } from '../../logic/hitTest.ts'
import { angleDelta, fitView, fromScreen, lerpView, toScreen, type MapView, type ViewLimits } from '../../logic/mapView.ts'
import { perspectiveLabel, perspectiveRotation, rotationText, type PerspectiveId } from '../../logic/perspective.ts'
import { quizMapView, quizReserved } from '../../logic/quizMap.ts'
import MapCanvas, { type MapCanvasApi } from '../MapCanvas.tsx'
import { PerspectiveMenu } from '../MapMenus.tsx'
import { REDUCED_MOTION, useMediaQuery } from '../useMediaQuery.ts'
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
  /** Giro elegido a mano (cuenta si perspective = 'free'). */
  freeRotation?: number
  /**
   * En Aprender (Ajustes 2, Paso 3): el mapa se gira como en Explorar, con el botón de
   * perspectiva y la brújula (que vuelve a "Norte arriba"). Con `home` (en las preguntas), si
   * la persona gira el mapa aparece "Volver a la vista de la pregunta".
   */
  controls?: { onPerspective: (id: PerspectiveId) => void; home?: PerspectiveId }
}

const FLY_MS = 600

function QuizMap({ model, perspective, names, places, onlyNames, selection, highlights, missedAt, focusEntries, accept, onTap, accesses = false, references = true, traffic = false, leftTab = false, freeRotation = 0, controls }: QuizMapProps) {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<MapCanvasApi>(null)
  const [view, setView] = useState<MapView | null>(null)
  const [menu, setMenu] = useState(false)
  const reducedMotion = useMediaQuery(REDUCED_MOTION)
  // ¿La persona movió el mapa? Entonces, si cambia el tamaño (se pliega o se abre el panel),
  // se respeta lo que miraba en vez de volver a encuadrar todo.
  const moved = useRef(false)
  const rotation = perspectiveRotation(perspective, model, freeRotation)
  const focusKey = focusEntries ? focusEntries.join() : null
  const focus = useMemo(() => (focusKey === null ? undefined : new Set(focusKey ? focusKey.split(',') : [])), [focusKey])
  // Lo último pedido (giro y portadas con nombre), para encuadrar sin volver a correr el efecto de medir.
  const wanted = useRef({ rotation, focus })
  wanted.current.focus = focus
  const fit = (w: number, h: number, rot: number) => quizMapView(model, rot, w, h, accesses, wanted.current.focus, leftTab, !!controls)

  // Mide el espacio y encuadra el óvalo completo con la perspectiva de la pregunta.
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => {
      const [w, h] = [el.clientWidth, el.clientHeight]
      setView((v) => {
        if (v && (moved.current || (v.width === w && v.height === h))) return v.width === w && v.height === h ? v : { ...v, width: w, height: h }
        moved.current = false
        return fit(w, h, wanted.current.rotation)
      })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [model, accesses, leftTab])

  // ── Viajar a una vista (con animación, salvo "reducir movimiento") ──
  const animation = useRef(0)
  const flyTo = (target: MapView) => {
    cancelAnimationFrame(animation.current)
    const from = canvas.current?.getLive() ?? view
    if (!from || reducedMotion) return setView(target)
    const t0 = performance.now()
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / FLY_MS)
      const ease = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2
      if (t < 1) {
        canvas.current?.applyLive(lerpView(from, target, ease))
        animation.current = requestAnimationFrame(step)
      } else setView(target)
    }
    animation.current = requestAnimationFrame(step)
  }
  useEffect(() => () => cancelAnimationFrame(animation.current), [])
  /** El óvalo completo, girado así (y se olvida lo que la persona había movido). */
  const showWhole = (rot: number) => {
    wanted.current.rotation = rot
    moved.current = false
    if (view) flyTo(fit(view.width, view.height, rot))
  }
  // Si cambia la perspectiva (la elige la persona o la pregunta), el mapa gira hacia ella.
  useEffect(() => {
    if (wanted.current.rotation !== rotation) showWhole(rotation)
  }, [rotation])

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

  // La vista de la pregunta: ¿la persona giró el mapa?
  const homeRotation = controls?.home ? perspectiveRotation(controls.home, model) : null
  const awayFromHome = homeRotation !== null && !!view && Math.abs(angleDelta(view.rotationDeg, homeRotation)) > 1
  const withControls = !!controls
  const reserved: ScreenRect[] = useMemo(() => {
    const r = quizReserved(W, H, leftTab)
    // El botón de perspectiva (arriba a la izquierda) y "Volver a la vista de la pregunta" (abajo, al centro).
    if (withControls) r.push({ x: 0, y: 0, width: 236, height: 56 }, { x: W / 2 - 150, y: H - 64, width: 300, height: 64 })
    return r
  }, [W, H, leftTab, withControls])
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
            // En Aprender, la brújula vuelve a "Norte arriba" (como en Explorar); en Practicar, a la vista de la pregunta.
            if (controls) {
              controls.onPerspective('north')
              showWhole(0)
            } else showWhole(rotation)
          }}
        />
      )}
      {controls && view && (
        <>
          <button
            type="button" data-ui onClick={() => setMenu(!menu)} aria-haspopup="menu" aria-expanded={menu}
            className="absolute left-2 top-2 z-20 flex min-h-[44px] max-w-[220px] items-center gap-2 rounded-full border border-line bg-white px-3.5 text-sm font-semibold text-ink shadow"
            title={rotationText(view.rotationDeg, model, [...data.entries, ...data.accesses])}
          >
            <span aria-hidden="true">🧭</span>
            <span className="truncate">
              {Math.abs(angleDelta(view.rotationDeg, rotation)) > 1 ? 'Giro libre' : perspectiveLabel(perspective, data.entries, data.accesses, data.segments)}
            </span>
            <span aria-hidden="true" className="text-faint">▾</span>
          </button>
          {menu && (
            <div className="absolute inset-0 z-30">
              <PerspectiveMenu
                value={perspective} entries={data.entries} segments={data.segments} accesses={data.accesses}
                onPick={(id) => {
                  controls.onPerspective(id)
                  // Elegir la misma perspectiva otra vez también endereza el mapa.
                  showWhole(perspectiveRotation(id, model, freeRotation))
                }}
                onClose={() => setMenu(false)}
              />
            </div>
          )}
          {awayFromHome && (
            <button
              type="button" data-ui
              onClick={() => {
                controls.onPerspective(controls.home!)
                showWhole(homeRotation)
              }}
              className="absolute bottom-8 left-1/2 z-20 min-h-[44px] -translate-x-1/2 whitespace-nowrap rounded-full border-2 border-wall bg-white px-4 text-sm font-bold text-wall shadow hover:bg-sand"
            >
              ↺ Volver a la vista de la pregunta
            </button>
          )}
        </>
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
