import { useLayoutEffect, useRef, useState } from 'react'
import { CATEGORY_COLORS, CATEGORY_LABELS } from '../components/categories.ts'
import Compass from '../components/Compass.tsx'
import VerifyMap from '../components/VerifyMap.tsx'
import {
  doubts,
  entries,
  intersections,
  landmarks,
  mapMeta,
  plazuelaElRecreoShape,
  ringShape,
  segments,
  streets,
  type Doubt,
  type LandmarkCategory,
  type Source,
} from '../data/index.ts'
import { buildRealLayout, buildSchemaLayout, type MapLayout } from '../logic/layout.ts'

// Pantalla "Verificar": dibuja el mapa desde los datos para compararlo con la
// imagen de referencia (vista Esquema) o con la realidad (vista Real), y lista las dudas.

const ZOOM_LEVELS = [100, 150, 200, 300, 400]

const SOURCE_LABELS: Record<Source, string> = {
  mapa: 'mapa',
  'confirmado-camila': 'confirmado por Camila',
  osm: 'OpenStreetMap',
}

// Las dos vistas se calculan una sola vez (los datos no cambian mientras la app corre).
type ViewMode = 'schema' | 'real'
const mapData = { intersections, segments, landmarks, entries }
const LAYOUTS: Record<ViewMode, MapLayout> = {
  schema: buildSchemaLayout(mapData, mapMeta.northAngleDeg),
  real: buildRealLayout(mapData, ringShape, { 'plazuela-el-recreo': plazuelaElRecreoShape }),
}
const VIEW_LABELS: Record<ViewMode, string> = {
  schema: 'Esquema (imagen)',
  real: 'Real (OSM)',
}
const VIEW_HELP: Record<ViewMode, string> = {
  schema:
    'Este mapa se dibuja solo con los datos (no usa la imagen). Compáralo con la imagen de referencia: misma orientación que la imagen.',
  real: 'Mismas calles, pero cada esquina en su posición real según OpenStreetMap. El norte está arriba.',
}

interface VerifyScreenProps {
  onBack: () => void
}

function VerifyScreen({ onBack }: VerifyScreenProps) {
  const [zoomIndex, setZoomIndex] = useState(0)
  const [view, setView] = useState<ViewMode>('schema')
  const layout = LAYOUTS[view]
  const scrollRef = useRef<HTMLDivElement>(null)
  // Centro visible antes de cambiar el zoom, para conservarlo después.
  const centerRef = useRef<{ fx: number; fy: number } | null>(null)

  const changeZoom = (delta: number) => {
    const el = scrollRef.current
    if (el) {
      centerRef.current = {
        fx: (el.scrollLeft + el.clientWidth / 2) / el.scrollWidth,
        fy: (el.scrollTop + el.clientHeight / 2) / el.scrollHeight,
      }
    }
    setZoomIndex((i) => Math.min(ZOOM_LEVELS.length - 1, Math.max(0, i + delta)))
  }

  useLayoutEffect(() => {
    const el = scrollRef.current
    const center = centerRef.current
    if (!el || !center) return
    el.scrollLeft = center.fx * el.scrollWidth - el.clientWidth / 2
    el.scrollTop = center.fy * el.scrollHeight - el.clientHeight / 2
    centerRef.current = null
  }, [zoomIndex])

  const pending = doubts.filter((d) => d.status === 'pending')
  const resolved = doubts.filter((d) => d.status === 'resolved')

  return (
    <main className="min-h-dvh bg-stone-50 pb-10 text-stone-800">
      <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-stone-200 bg-stone-50/95 px-4 py-3 backdrop-blur">
        <button
          type="button"
          onClick={onBack}
          className="rounded-lg px-2 py-1 text-amber-800 hover:bg-amber-100"
        >
          ← Volver
        </button>
        <h1 className="text-lg font-bold">Verificar datos del mapa</h1>
      </header>

      <section className="mx-auto max-w-4xl px-4 pt-4">
        {/* Selector de vista: dos botones que funcionan como interruptor */}
        <div role="radiogroup" aria-label="Vista del mapa" className="inline-flex rounded-lg bg-stone-200 p-1">
          {(Object.keys(VIEW_LABELS) as ViewMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              role="radio"
              aria-checked={view === mode}
              onClick={() => setView(mode)}
              className={`rounded-md px-3 py-1.5 text-sm font-semibold ${
                view === mode ? 'bg-white text-amber-900 shadow' : 'text-stone-600'
              }`}
            >
              {VIEW_LABELS[mode]}
            </button>
          ))}
        </div>
        <p className="mt-2 text-sm text-stone-600">{VIEW_HELP[view]}</p>

        <div className="relative mt-3">
          <div
            ref={scrollRef}
            className="max-h-[70dvh] overflow-auto rounded-xl border border-stone-300 bg-white"
          >
            <VerifyMap
              streets={streets}
              segments={segments}
              landmarks={landmarks}
              entries={entries}
              doubts={doubts}
              layout={layout}
              widthPercent={ZOOM_LEVELS[zoomIndex]}
            />
          </div>
          <Compass northAngleDeg={layout.northAngleDeg} className="pointer-events-none absolute top-3 left-3" />
          {view === 'real' && (
            // Crédito obligatorio de OpenStreetMap (licencia ODbL): siempre visible en esta vista.
            <p className="pointer-events-none absolute bottom-2 left-2 rounded bg-white/85 px-1.5 py-0.5 text-[11px] text-stone-700">
              © OpenStreetMap contributors
            </p>
          )}
          <div className="absolute right-3 bottom-3 flex flex-col gap-2">
            <button
              type="button"
              aria-label="Acercar"
              onClick={() => changeZoom(1)}
              disabled={zoomIndex === ZOOM_LEVELS.length - 1}
              className="h-11 w-11 rounded-full bg-amber-800 text-2xl font-bold text-white shadow-lg disabled:opacity-40"
            >
              +
            </button>
            <button
              type="button"
              aria-label="Alejar"
              onClick={() => changeZoom(-1)}
              disabled={zoomIndex === 0}
              className="h-11 w-11 rounded-full bg-amber-800 text-2xl font-bold text-white shadow-lg disabled:opacity-40"
            >
              −
            </button>
          </div>
        </div>

        <Legend />

        <p className="mt-4 text-sm text-stone-600">
          {streets.length} calles · {intersections.length} esquinas · {segments.length} cuadras ·{' '}
          {landmarks.length} lugares · {entries.length} entradas
        </p>

        <h2 className="mt-6 text-lg font-bold">Dudas pendientes ({pending.length})</h2>
        {pending.length === 0 ? (
          <p className="mt-2 text-sm text-stone-600">No hay dudas pendientes.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {pending.map((d) => (
              <DoubtItem key={d.id} doubt={d} />
            ))}
          </ul>
        )}

        <h2 className="mt-6 text-lg font-bold">Dudas resueltas ({resolved.length})</h2>
        <ul className="mt-2 space-y-2">
          {resolved.map((d) => (
            <DoubtItem key={d.id} doubt={d} />
          ))}
        </ul>
      </section>
    </main>
  )
}

function DoubtItem({ doubt }: { doubt: Doubt }) {
  const badge =
    doubt.status === 'resolved'
      ? 'bg-green-100 text-green-800'
      : doubt.kind === 'osm'
        ? 'bg-yellow-200 text-yellow-900'
        : 'bg-red-100 text-red-800'
  const badgeText =
    doubt.status === 'resolved'
      ? 'Resuelta'
      : doubt.kind === 'osm'
        ? 'Diferencia con OSM'
        : 'Pendiente'
  return (
    <li className="rounded-lg border border-stone-200 bg-white p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-stone-500">{doubt.id}</span>
        <span className={`rounded px-2 py-0.5 text-xs font-semibold ${badge}`}>{badgeText}</span>
        <span className="font-semibold">{doubt.title}</span>
      </div>
      <p className="mt-1 text-sm text-stone-700">{doubt.detail}</p>
      {doubt.reason && (
        <p className="mt-1 text-sm text-stone-700">
          <span className="font-semibold">Por qué:</span> {doubt.reason}
        </p>
      )}
      {doubt.source && (
        <p className="mt-1 text-xs text-stone-500">Fuente: {SOURCE_LABELS[doubt.source]}</p>
      )}
    </li>
  )
}

function Legend() {
  const items = [
    { swatch: 'bg-slate-400', text: 'Av. España (doble sentido)' },
    { swatch: 'bg-[#e9c98f]', text: 'Tramo peatonal' },
    { swatch: 'bg-red-600', text: 'Duda pendiente' },
    { swatch: 'bg-yellow-400', text: 'Diferencia con OSM' },
  ]
  return (
    <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-600">
      <li className="flex items-center gap-1">
        {/* Triángulo dibujado en SVG (el carácter ▶ se ve como emoji en algunos celulares) */}
        <svg viewBox="-12 -12 24 24" className="h-3 w-3" aria-hidden="true">
          <path d="M 12 0 L -10 -10 L -10 10 Z" fill="#1e293b" />
        </svg>
        Sentido del tránsito
      </li>
      {items.map((i) => (
        <li key={i.text} className="flex items-center gap-1">
          <span className={`inline-block h-3 w-3 rounded-sm ${i.swatch}`} />
          {i.text}
        </li>
      ))}
      {(Object.keys(CATEGORY_LABELS) as LandmarkCategory[]).map((c) => (
        <li key={c} className="flex items-center gap-1">
          <span
            className="inline-block h-3 w-3 rounded-full"
            style={{ backgroundColor: CATEGORY_COLORS[c] }}
          />
          {CATEGORY_LABELS[c]}
        </li>
      ))}
    </ul>
  )
}

export default VerifyScreen
