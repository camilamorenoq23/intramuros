import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import BottomSheet from '../components/BottomSheet.tsx'
import CityMap, { type ScreenRect } from '../components/CityMap.tsx'
import Compass from '../components/Compass.tsx'
import MapLegend from '../components/MapLegend.tsx'
import { REDUCED_MOTION, WIDE_SCREEN, useMediaQuery } from '../components/useMediaQuery.ts'
import {
  carriageways,
  contextAreas,
  contextLines,
  entries,
  footways,
  intersections,
  landmarkBuildings,
  landmarks,
  mapAreas,
  mapMeta,
  segments,
  streets,
} from '../data/index.ts'
import { buildCityMap, centroid, type Pt } from '../logic/cityMap.ts'
import { fitView, focusView, type MapView, type Padding } from '../logic/mapView.ts'

// Maqueta de la Fase 2 (Pasos A y B): el mapa con el estilo final, en la
// orientación "Como mi imagen" (norte a 135°). Sirve para revisar el diseño
// antes de construir el modo Explorar.
//
// Celular: el mapa ocupa toda la pantalla y abajo hay un panel arrastrable
// (en el Paso C mostrará lo que se toque). Compu: el panel es una tarjeta flotante.

export type MockupFocus = 'completo' | 'plaza' | 'recreo' | 'gamarra'

/** Opciones extra por la dirección, para las capturas: …/#maqueta/completo/transito */
export type MockupOption = 'transito' | 'panel'

const model = buildCityMap({
  streets, intersections, segments, landmarks, entries,
  areas: mapAreas, footways, carriageways,
  buildings: landmarkBuildings, contextLines, contextAreas,
})

const areaCenter = (id: string): Pt => centroid(model.areas.find((a) => a.id === id)!.points.slice(0, -1))
const landmarkAt = (id: string): Pt => model.landmarks.find((l) => l.id === id)!.at

/** Acercamientos: centro y cuántos metros alrededor se ven. */
const FOCUS: Record<Exclude<MockupFocus, 'completo'>, { center: () => Pt; radius: number }> = {
  plaza: { center: () => areaCenter('plaza-de-armas'), radius: 150 },
  recreo: { center: () => areaCenter('plazuela-el-recreo'), radius: 125 },
  gamarra: { center: () => centroid([landmarkAt('plaza-vea'), landmarkAt('colegio-raimondi')]), radius: 120 },
}

const LABELS: Record<MockupFocus, string> = {
  completo: 'Completo',
  plaza: 'Plaza de Armas',
  recreo: 'El Recreo',
  gamarra: 'Gamarra',
}

const PEEK = 58 // alto del panel asomado (celular), en px
const CARD_WIDTH = 288 // ancho de la tarjeta (compu), en px

interface MockupScreenProps {
  focus: MockupFocus
  option?: MockupOption
  onFocus: (focus: MockupFocus) => void
  onBack: () => void
}

function MockupScreen({ focus, option, onFocus, onBack }: MockupScreenProps) {
  const boxRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<{ width: number; height: number } | null>(null)
  const wide = useMediaQuery(WIDE_SCREEN)
  const reducedMotion = useMediaQuery(REDUCED_MOTION)
  const [trafficOn, setTrafficOn] = useState(option === 'transito')
  const [panelOpen, setPanelOpen] = useState(option === 'panel')
  const traffic = trafficOn && !reducedMotion

  // Mide el espacio disponible para el mapa (y lo vuelve a medir si cambia).
  useLayoutEffect(() => {
    const el = boxRef.current
    if (!el) return
    const measure = () => setSize({ width: el.clientWidth, height: el.clientHeight })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const rotation = mapMeta.northAngleDeg
  let view: MapView | null = null
  let reserved: ScreenRect[] = []
  if (size) {
    const { width: w, height: h } = size
    // Espacio tapado por el panel: el mapa se centra en lo que queda libre.
    const pad: Padding = wide
      ? { top: 12, right: 12, bottom: 12, left: Math.min(CARD_WIDTH + 24, w * 0.25) }
      : { top: 4, right: 4, bottom: PEEK + 4, left: 4 }
    view =
      focus === 'completo'
        ? // Celular (vertical): el óvalo llena el ancho. Compu: entran también las avenidas de entrada.
          fitView(wide ? model.extent : model.ovalExtent, rotation, w, h, pad)
        : focusView(FOCUS[focus].center(), FOCUS[focus].radius, rotation, w, h, pad)
    // Zonas donde no deben caer nombres de calles: brújula, crédito y panel.
    reserved = [
      { x: w - 60, y: 0, width: 60, height: 60 },
      wide
        ? { x: w - 200, y: h - 22, width: 200, height: 22 }
        : { x: w - 200, y: h - PEEK - 22, width: 200, height: 22 },
      wide ? { x: 0, y: 0, width: CARD_WIDTH + 16, height: h } : { x: 0, y: h - PEEK, width: w, height: PEEK },
    ]
  }

  const trafficSwitch = (
    <label className={`flex shrink-0 items-center gap-2 text-xs font-semibold ${reducedMotion ? 'text-stone-400' : 'text-stone-700'}`}>
      <span>Tránsito animado</span>
      <input
        type="checkbox" role="switch" checked={traffic} disabled={reducedMotion}
        onChange={(e) => setTrafficOn(e.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className="relative h-5 w-9 rounded-full bg-stone-300 transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:transition-transform peer-checked:bg-[#e0861b] peer-checked:after:translate-x-4 peer-focus-visible:ring-2 peer-focus-visible:ring-amber-600"
      />
    </label>
  )

  const panelBody: ReactNode = (
    <div className="space-y-3 text-sm text-stone-700">
      <p>
        En el próximo paso, aquí verás el nombre de lo que toques en el mapa, sus cruces y el sentido de sus calles.
      </p>
      {reducedMotion && (
        <p className="rounded-md bg-amber-50 px-2 py-1.5 text-xs text-amber-900">
          El tránsito animado está apagado porque tu dispositivo pide <b>reducir el movimiento</b>.
        </p>
      )}
      <MapLegend landmarks={landmarks} defaultOpen={wide || option === 'panel'} />
    </div>
  )

  return (
    <main className="flex h-dvh flex-col bg-[#f4ecdf]">
      <header className="flex items-center gap-2 border-b border-stone-300 bg-white/90 px-2 py-1.5">
        <button type="button" onClick={onBack} className="rounded px-2 py-1 text-sm font-semibold text-amber-900 hover:bg-amber-100">
          ←
        </button>
        <h1 className="mr-auto hidden shrink-0 text-sm font-bold text-stone-800 sm:block">Maqueta · {LABELS[focus]}</h1>
        <nav className="flex min-w-0 gap-1 overflow-x-auto">
          {(Object.keys(LABELS) as MockupFocus[]).map((f) => (
            <button
              key={f} type="button" onClick={() => onFocus(f)}
              className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${
                f === focus ? 'bg-[#1f2d4d] text-white' : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
              }`}
            >
              {LABELS[f]}
            </button>
          ))}
        </nav>
      </header>
      <div ref={boxRef} className="relative flex-1 overflow-hidden">
        {view && size && <CityMap model={model} view={view} streets={streets} reserved={reserved} traffic={traffic} />}
        <Compass northAngleDeg={rotation} className="absolute right-2 top-2" />
        <p
          className="absolute right-1 rounded bg-white/85 px-1.5 py-0.5 text-[10px] text-stone-600"
          style={{ bottom: wide ? 4 : PEEK + 4 }}
        >
          © <a href="https://www.openstreetmap.org/copyright" className="underline">OpenStreetMap</a> contributors
        </p>

        {wide ? (
          <aside
            className="absolute bottom-3 left-3 top-3 z-10 flex flex-col gap-3 overflow-y-auto rounded-2xl border border-stone-300 bg-white p-4 shadow-lg"
            style={{ width: CARD_WIDTH, maxHeight: 'calc(100% - 24px)', height: 'fit-content' }}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-stone-900">Toca una calle o un lugar</h2>
            </div>
            {trafficSwitch}
            {panelBody}
          </aside>
        ) : (
          size && (
            <BottomSheet peek={PEEK} openHeight={Math.round(size.height * 0.6)} open={panelOpen} onOpenChange={setPanelOpen}>
              <div className="mb-2 flex h-10 items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-stone-900">Toca una calle o un lugar</h2>
                {trafficSwitch}
              </div>
              {panelBody}
            </BottomSheet>
          )
        )}
      </div>
    </main>
  )
}

export default MockupScreen
