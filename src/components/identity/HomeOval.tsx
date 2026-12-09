import { useMemo } from 'react'
import type { CityMapModel, Pt } from '../../logic/cityMap.ts'
import { fitView, toScreen } from '../../logic/mapView.ts'
import { portalsOf } from '../../logic/portals.ts'
import { portalArchPath } from '../mapOverlay.tsx'
import { MAP_STYLE } from '../mapStyle.ts'
import { THEME_COLORS as C } from './theme.ts'

// El óvalo de la portada de la app (Ajustes 2, Paso 4), con el norte arriba: manzanas, la
// Av. España como muralla y las portadas. Se mueve solo con CSS y SVG (sin librerías):
// - al cargar, la muralla se dibuja con un trazo y las portadas aparecen una por una, cuando
//   el trazo llega a cada una;
// - al pasar el cursor o enfocar un camino: Explorar ilumina las calles, Aprender hace brillar
//   la muralla y Practicar deja caer un pin en una esquina.
// Con "reducir movimiento", nada se mueve: todo aparece de una vez (las clases están en index.css).

export type HomeHighlight = 'explorar' | 'aprender' | 'practicar' | null

/** Tamaño de trabajo: el dibujo se recorta después al óvalo, para que llene su columna. */
const SIZE = 600
/** El trazo de la muralla: cuánto espera y cuánto dura (las portadas aparecen a su paso). */
const DRAW_DELAY = 0.15
const DRAW_TIME = 1.6
/** La esquina del pin de Practicar: Pizarro con Junín, a una cuadra de la Plaza de Armas. */
const PIN_CORNER = 'junin-pizarro'

export function HomeOval({ model, highlight }: { model: CityMapModel; highlight: HomeHighlight }) {
  const s = useMemo(() => {
    const view = fitView(model.ovalExtent, 0, SIZE, SIZE, 0)
    const S = (p: Pt) => toScreen(view, p)
    const line = (pts: Pt[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${S(p).x.toFixed(1)} ${S(p).y.toFixed(1)}`).join('')
    const oval = model.ovalExtent.map(S)
    // Largo acumulado de la muralla en cada vértice (0 a 1): cuándo llega el trazo.
    const acc = [0]
    for (let i = 1; i <= oval.length; i++) acc.push(acc[i - 1] + Math.hypot(oval[i % oval.length].x - oval[i - 1].x, oval[i % oval.length].y - oval[i - 1].y))
    const total = acc[acc.length - 1]
    const r = 11
    const portals = portalsOf(model).map((p) => {
      const at = S(p.at)
      let best = 0
      oval.forEach((q, i) => {
        if (Math.hypot(q.x - at.x, q.y - at.y) < Math.hypot(oval[best].x - at.x, oval[best].y - at.y)) best = i
      })
      return { id: p.id, at, delay: DRAW_DELAY + (acc[best] / total) * DRAW_TIME }
    })
    const xs = oval.map((p) => p.x)
    const ys = oval.map((p) => p.y)
    const m = r * 1.8 // aire para las marcas de las portadas, que van sobre el borde
    const box = { x: Math.min(...xs) - m, y: Math.min(...ys) - m - 14, w: Math.max(...xs) - Math.min(...xs) + 2 * m, h: Math.max(...ys) - Math.min(...ys) + 2 * m + 14 }
    const corner = model.corners.find((c) => c.id === PIN_CORNER)
    return {
      box, r, portals,
      oval: line(model.ovalExtent) + 'Z',
      blocks: model.blocks.map((b) => ({ id: b.id, d: line(b.points) + 'Z', square: b.isSquare })),
      streets: model.streets.filter((x) => x.streetId !== 'av-espana' && !x.hidden).map((x) => ({ id: x.segmentId, d: line(x.points) })),
      pin: corner ? S(corner.at) : null,
    }
  }, [model])
  const { box } = s
  return (
    <svg
      viewBox={`${box.x.toFixed(1)} ${box.y.toFixed(1)} ${box.w.toFixed(1)} ${box.h.toFixed(1)}`}
      className="home-oval h-full w-full" data-highlight={highlight ?? undefined}
      role="img" aria-label={`El óvalo del Centro Histórico con sus ${s.portals.length} portadas, con el norte arriba`}
    >
      <defs>
        <filter id="home-glow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="7" />
        </filter>
      </defs>
      <path d={s.oval} fill={MAP_STYLE.street} />
      {s.blocks.map((b) => <path key={b.id} d={b.d} fill={b.square ? MAP_STYLE.squareFloor : MAP_STYLE.block} />)}
      {/* Explorar: las calles se iluminan */}
      <g className="home-streets" fill="none" stroke={C.ochre} strokeWidth={4} strokeLinecap="round">
        {s.streets.map((x) => <path key={x.id} d={x.d} />)}
      </g>
      {/* Aprender: la muralla brilla (un resplandor detrás del trazo) */}
      <path className="home-glow" d={s.oval} fill="none" stroke={C.ochre} strokeWidth={16} filter="url(#home-glow)" />
      <path className="home-wall" d={s.oval} pathLength={1} fill="none" stroke={C.wall} strokeWidth={7} strokeLinejoin="round" style={{ animationDelay: `${DRAW_DELAY}s`, animationDuration: `${DRAW_TIME}s` }} />
      {s.portals.map((p) => (
        <g key={p.id} transform={`translate(${p.at.x.toFixed(1)} ${p.at.y.toFixed(1)})`}>
          <g className="home-portal" style={{ animationDelay: `${p.delay.toFixed(2)}s` }}>
            <rect x={-s.r} y={-s.r} width={2 * s.r} height={2 * s.r} rx={s.r * 0.3} fill={MAP_STYLE.portal} stroke="#ffffff" strokeWidth={1.5} />
            <path d={portalArchPath(s.r)} fill="none" stroke={MAP_STYLE.portalArch} strokeWidth={s.r * 0.17} strokeLinecap="round" />
          </g>
        </g>
      ))}
      {/* Practicar: un pin cae en una esquina */}
      {s.pin && (
        <g transform={`translate(${s.pin.x.toFixed(1)} ${s.pin.y.toFixed(1)})`}>
          <g className="home-pin"><g transform="scale(1.5)">
            <ellipse cx={0} cy={0} rx={6} ry={2.5} fill="rgba(0,0,0,0.3)" />
            <path d="M0 0 C-4 -9 -13 -15 -13 -25 A13 13 0 1 1 13 -25 C13 -15 4 -9 0 0Z" fill={C.almagre} stroke="#ffffff" strokeWidth={2} />
            <circle cx={0} cy={-25} r={5} fill="#ffffff" />
          </g></g>
        </g>
      )}
      <g transform={`translate(${(box.x + box.w - 12).toFixed(1)} ${(box.y + 16).toFixed(1)})`} aria-hidden="true">
        <path d="M0 -10 L5 4 L0 1 L-5 4 Z" fill={C.wall} />
        <text y={15} textAnchor="middle" fontSize={11} fontWeight={700} fill={C.wall}>N</text>
      </g>
    </svg>
  )
}
