import { useLayoutEffect, useRef, useState } from 'react'
import CityMap from '../components/CityMap.tsx'
import Compass from '../components/Compass.tsx'
import {
  carriageways,
  entries,
  footways,
  intersections,
  landmarks,
  mapAreas,
  mapMeta,
  segments,
  streets,
} from '../data/index.ts'
import { buildCityMap, centroid, type Pt } from '../logic/cityMap.ts'
import { fitView, focusView, type MapView } from '../logic/mapView.ts'

// Maqueta de la Fase 2 (Paso A): el mapa con el estilo final, estático, en la
// orientación "Como mi imagen" (norte a 135°). Sirve para revisar el diseño
// antes de construir el modo Explorar.

export type MockupFocus = 'completo' | 'plaza' | 'recreo' | 'gamarra'

const model = buildCityMap({
  streets, intersections, segments, landmarks, entries,
  areas: mapAreas, footways, carriageways,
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

interface MockupScreenProps {
  focus: MockupFocus
  onFocus: (focus: MockupFocus) => void
  onBack: () => void
}

function MockupScreen({ focus, onFocus, onBack }: MockupScreenProps) {
  const boxRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<{ width: number; height: number } | null>(null)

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
  if (size) {
    view =
      focus === 'completo'
        ? fitView(model.extent, rotation, size.width, size.height, 10)
        : focusView(FOCUS[focus].center(), FOCUS[focus].radius, rotation, size.width, size.height)
  }

  return (
    <main className="flex h-dvh flex-col bg-[#f4ecdf]">
      <header className="flex items-center gap-2 border-b border-stone-300 bg-white/90 px-3 py-2">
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
        {view && size && (
          <CityMap
            model={model} view={view} streets={streets}
            // Brújula (arriba a la derecha) y crédito de OSM (abajo a la derecha).
            reserved={[
              { x: size.width - 60, y: 0, width: 60, height: 60 },
              { x: size.width - 200, y: size.height - 22, width: 200, height: 22 },
            ]}
          />
        )}
        <Compass northAngleDeg={rotation} className="absolute right-2 top-2" />
        <p className="absolute bottom-1 right-1 rounded bg-white/85 px-1.5 py-0.5 text-[10px] text-stone-600">
          © <a href="https://www.openstreetmap.org/copyright" className="underline">OpenStreetMap</a> contributors
        </p>
      </div>
    </main>
  )
}

export default MockupScreen
