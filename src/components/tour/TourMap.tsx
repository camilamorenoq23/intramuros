import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as data from '../../data/index.ts'
import type { CityMapModel, Pt } from '../../logic/cityMap.ts'
import { fitView, lerpView, toScreen, type MapView, type ViewLimits } from '../../logic/mapView.ts'
import type { Tour } from '../../logic/tour.ts'
import MapCanvas, { type MapCanvasApi } from '../MapCanvas.tsx'
import type { ScreenRect } from '../mapOverlay.tsx'
import { MAP_STYLE } from '../mapStyle.ts'
import { THEME_COLORS as C } from '../identity/theme.ts'
import { REDUCED_MOTION, useMediaQuery } from '../useMediaQuery.ts'

// Mapa del recorrido guiado (Fase 6, Paso B): un tramo (una calle) por pantalla, como un GPS.
// - El mapa gira para que avances hacia arriba de la pantalla en la calle de este tramo, y al pasar
//   al siguiente gira con una animación corta (sin animación si se pidió "reducir movimiento").
// - Encima, el camino: la calle de ahora en ocre con borde oscuro, el resto del tramo punteado, lo ya
//   caminado en puntitos; un círculo con flecha donde estás y un punto almagre donde llegas.
// - La brújula vuelve a la vista del tramo (si moviste el mapa).

const FLY_MS = 650
/** Píxeles por metro, como máximo: un tramo corto no llena toda la pantalla. */
const MAX_SCALE = 2.2
/** Margen alrededor del tramo (px). */
const PADDING = { top: 90, bottom: 80, left: 70, right: 70 }

interface TourMapProps {
  model: CityMapModel
  tour: Tour
  /** Tramo (entre dos paradas) y calle dentro del tramo, desde 0. */
  leg: number
  run: number
  /** Zonas tapadas por el panel o botones (ahí no van nombres). */
  reserved?: ScreenRect[]
}

function TourMap({ model, tour, leg, run, reserved = [] }: TourMapProps) {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<MapCanvasApi>(null)
  const [view, setView] = useState<MapView | null>(null)
  const reducedMotion = useMediaQuery(REDUCED_MOTION)
  const l = tour.legs[leg]
  const r = l.runs[run]
  const target = model.landmarks.find((x) => x.id === l.to)?.at

  /** La vista de este tramo: girada según la calle, con todo el tramo (y su llegada) a la vista. */
  const fit = (w: number, h: number): MapView => {
    const pts = [...l.runs.flatMap((x) => x.path), ...(target ? [target] : [])]
    const fitted = fitView(pts, r.rotation, w, h, PADDING)
    return { ...fitted, scale: Math.min(fitted.scale, MAX_SCALE) }
  }

  // Medir el espacio (y volver a encuadrar si cambia de tamaño).
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => setView((v) => (v && v.width === el.clientWidth && v.height === el.clientHeight ? v : fit(el.clientWidth, el.clientHeight)))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [model])

  // Al cambiar de tramo: el mapa gira y viaja a la vista nueva.
  const animation = useRef(0)
  const flyTo = (to: MapView) => {
    cancelAnimationFrame(animation.current)
    const from = canvas.current?.getLive() ?? view
    if (!from || reducedMotion) return setView(to)
    const t0 = performance.now()
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / FLY_MS)
      const ease = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2
      if (t < 1) {
        canvas.current?.applyLive(lerpView(from, to, ease))
        animation.current = requestAnimationFrame(step)
      } else setView(to)
    }
    animation.current = requestAnimationFrame(step)
  }
  useEffect(() => {
    if (view) flyTo(fit(view.width, view.height))
  }, [leg, run])
  useEffect(() => () => cancelAnimationFrame(animation.current), [])

  const W = view?.width ?? 0
  const H = view?.height ?? 0
  const limits: ViewLimits | null = useMemo(() => {
    if (!W || !H) return null
    const xs = model.extent.map((p) => p.x)
    const ys = model.extent.map((p) => p.y)
    return { minScale: fitView(model.ovalExtent, 0, W, H, 0).scale * 0.6, maxScale: 8, box: { minX: Math.min(...xs) - 150, maxX: Math.max(...xs) + 150, minY: Math.min(...ys) - 150, maxY: Math.max(...ys) + 150 } }
  }, [model, W, H])

  const free: ScreenRect = useMemo(() => ({ x: 0, y: 0, width: W, height: H }), [W, H])
  const selection = useMemo(() => ({ kind: 'landmark' as const, id: l.to }), [l.to])
  const none = useMemo(() => new Set<string>(), [])

  const line = (pts: Pt[]) => (view ? pts.map((p) => toScreen(view, p)).map((s) => `${s.x},${s.y}`).join(' ') : '')
  const walked = tour.legs.slice(0, leg).flatMap((x) => x.runs.map((y) => y.path))
  const me = view ? toScreen(view, r.path[0]) : null
  const end = view ? toScreen(view, l.runs.at(-1)!.path.at(-1)!) : null

  return (
    <div ref={box} className="relative h-full w-full overflow-hidden" style={{ background: MAP_STYLE.background }}>
      {view && limits && (
        <MapCanvas
          model={model} streets={data.streets} view={view} limits={limits}
          layers={{ names: true, arrows: true, places: true, buildings: true, context: true, references: true, traffic: false }}
          ghost={false} revealed={none} selection={selection} reserved={reserved} free={free} apiRef={canvas}
          onCommit={(next) => setView(next)} onTap={() => {}} onReveal={() => {}} onDoubleTap={() => {}}
          onCompass={() => flyTo(fit(W, H))}
        />
      )}
      {view && (
        // El camino se dibuja con la cámara asentada: mientras arrastras el mapa, espera a que sueltes.
        <svg className="pointer-events-none absolute inset-0 z-[5]" width={W} height={H} aria-hidden="true">
          {walked.map((p, i) => (
            <polyline key={i} points={line(p)} fill="none" stroke={C.ink} strokeOpacity={0.5} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="2 9" />
          ))}
          {l.runs.map((x, i) => (
            <g key={i} opacity={i < run ? 0.55 : 1}>
              <polyline points={line(x.path)} fill="none" stroke={C.ink} strokeWidth={i === run ? 13 : 9} strokeLinecap="round" strokeLinejoin="round" />
              <polyline
                points={line(x.path)} fill="none" stroke={C.ochre} strokeWidth={i === run ? 7 : 4} strokeLinecap="round" strokeLinejoin="round"
                strokeDasharray={i === run ? undefined : '9 7'}
              />
            </g>
          ))}
          {end && <circle cx={end.x} cy={end.y} r={9} fill={C.almagre} stroke="#fff" strokeWidth={3} />}
          {me && (
            <g transform={`translate(${me.x} ${me.y})`}>
              <circle r={14} fill={C.wall} stroke="#fff" strokeWidth={3} />
              <path d="M0 -8 L6.5 5.5 L0 2.5 L-6.5 5.5 Z" fill={C.onWall} />
            </g>
          )}
        </svg>
      )}
      <p className="absolute bottom-1 right-1 z-10 rounded bg-white/85 px-1.5 py-0.5 text-[10px] text-muted">
        © <a href="https://www.openstreetmap.org/copyright" className="underline">OpenStreetMap</a> contributors
      </p>
    </div>
  )
}

export default TourMap
