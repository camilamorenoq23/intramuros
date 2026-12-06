import type { CSSProperties } from 'react'
import type { CityMapModel, Pt } from '../logic/cityMap.ts'
import { toScreen, type MapView } from '../logic/mapView.ts'

// Capa de "tránsito animado": puntitos que avanzan por cada calle en su sentido.
//
// Truco para que sea liviano en el celular: TODAS las calles van en un solo
// trazo punteado (un punto cada GAP píxeles). Una animación CSS corre ese
// punteado (stroke-dashoffset) y como cada tramo está dibujado en el sentido del
// tránsito, los puntitos avanzan en ese sentido. Es un solo elemento animado,
// no cientos. Las reglas de la animación están en src/index.css.
// Si el celular tiene "reducir movimiento", el CSS la detiene (y la pantalla ni
// siquiera la muestra).

const CAR_GAP = 28 // px entre autos (igual que en index.css)
const WALK_GAP = 22 // px entre peatones (igual que en index.css)

interface TrafficLayerProps {
  model: CityMapModel
  view: MapView
  style?: CSSProperties
}

/** Línea corrida hacia un costado (para separar los dos sentidos de una calle de doble sentido). */
function shifted(pts: Pt[], offset: number): Pt[] {
  const [a, b] = [pts[0], pts.at(-1)!]
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1
  const [nx, ny] = [-(b.y - a.y) / len, (b.x - a.x) / len]
  return pts.map((p) => ({ x: p.x + nx * offset, y: p.y + ny * offset }))
}

const d = (pts: Pt[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('')

function TrafficLayer({ model, view, style }: TrafficLayerProps) {
  const S = (p: Pt) => toScreen(view, p)
  const lane = Math.max(1.5, 2.5 * view.scale) // separación de los dos sentidos, en px
  const cars: string[] = []
  const walkers: string[] = []
  for (const s of model.streets) {
    if (s.hidden || model.splitSegmentIds.has(s.segmentId)) continue
    const pts = s.points.map(S)
    if (s.pedestrian) {
      walkers.push(d(shifted(pts, lane * 1.4)), d(shifted([...pts].reverse(), lane * 1.4)))
    } else if (s.flow === 'twoway') {
      // Se maneja por la derecha: cada sentido va corrido a su derecha.
      cars.push(d(shifted(pts, lane)), d(shifted([...pts].reverse(), lane)))
    } else {
      cars.push(d(pts))
    }
  }
  // Calzadas dobles (Av. España y Gamarra): ya están en el sentido del tránsito.
  for (const c of model.carriageways) cars.push(d(c.points.map(S)))

  const dot = Math.max(2.6, Math.min(4.5, view.scale * 3.5))
  return (
    <svg
      width={view.width} height={view.height} viewBox={`0 0 ${view.width} ${view.height}`}
      style={{ ...style, willChange: 'transform', pointerEvents: 'none' }} aria-hidden="true"
    >
      <g fill="none" strokeLinecap="round">
        <path className="traffic-walk" d={walkers.join('')} stroke="#6b4a22" strokeWidth={dot * 0.7} strokeDasharray={`0 ${WALK_GAP}`} />
        <path className="traffic-cars" d={cars.join('')} stroke="#ffffff" strokeWidth={dot + 2} strokeDasharray={`0 ${CAR_GAP}`} />
        <path className="traffic-cars" d={cars.join('')} stroke="#e0861b" strokeWidth={dot} strokeDasharray={`0 ${CAR_GAP}`} />
      </g>
    </svg>
  )
}

export default TrafficLayer
