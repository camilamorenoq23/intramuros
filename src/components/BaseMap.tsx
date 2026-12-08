import { memo, useMemo, type ReactNode } from 'react'
import type { CityMapModel, Pt } from '../logic/cityMap.ts'
import { polygonArea, WIDTHS } from '../logic/cityMap.ts'
import type { MapTarget } from '../logic/explore.ts'
import { MAP_STYLE } from './mapStyle.ts'

// Fondo del mapa, dibujado UNA vez en METROS (no en píxeles).
// Para moverlo, acercarlo o girarlo no se vuelve a dibujar: solo cambia la
// "matriz" del grupo que lo contiene (ver MapCanvas). Eso es lo que hace que el
// giro con los dedos sea fluido en el celular.
// Lo único que depende del acercamiento son algunos grosores mínimos (para que
// una línea no desaparezca de lejos); se recalculan al soltar el dedo.

/** Línea SVG en metros (con un decimal: 10 cm de precisión). */
const d = (pts: Pt[], close = false) =>
  pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('') + (close ? 'Z' : '')

interface BaseShapesProps {
  model: CityMapModel
  /** Píxeles por metro de la cámara "asentada" (para los grosores mínimos). */
  scale: number
  zoomedIn: boolean
  buildings: boolean
  context: boolean
  /** Capa "Puntos de referencia" (Fase 4, Paso 3). */
  references: boolean
}

/** Las formas del fondo (memorizadas: solo se rehacen si cambian sus datos). */
export const BaseShapes = memo(function BaseShapes({ model, scale, zoomedIn, buildings, context, references }: BaseShapesProps) {
  // Las rutas (en metros) no dependen de la cámara: se arman una sola vez.
  const paths = useMemo(() => {
    const pizarro = model.streets.find((s) => s.pedestrian)
    const [a, b] = pizarro?.points ?? [{ x: 0, y: 0 }, { x: 1, y: 0 }]
    return {
      refOutside: model.references.filter((r) => r.points && !r.inside && r.kind === 'building').map((r) => ({ id: r.id, d: d(r.points!, true) })),
      refInside: model.references.filter((r) => r.points && r.inside && r.kind === 'building').map((r) => ({ id: r.id, d: d(r.points!, true) })),
      wallRemains: model.references.filter((r) => r.points && r.kind !== 'building').map((r) => ({ id: r.id, d: d(r.points!, true) })),
      minor: model.contextLines.filter((c) => c.rank === 'minor').map((c) => d(c.points)).join(''),
      major: model.contextLines.filter((c) => c.rank === 'major').map((c) => d(c.points)).join(''),
      median: model.median ? d(model.median.outer, true) + d(model.median.inner, true) : '',
      blocks: model.blocks.map((b) => ({ id: b.id, d: d(b.points, true), isSquare: b.isSquare })),
      buildings: model.buildings.map((b) => ({ id: b.landmarkId, d: d(b.points, true) })),
      areas: model.areas.map((a) => ({ ...a, d: d(a.points, true), size: polygonArea(a.points) })),
      footways: model.footways.map((f) => d(f)).join(''),
      entries: model.entries.map((e) => ({ id: e.id, d: d([e.from, e.to]) })),
      streets: model.streets
        .filter((s) => !s.hidden && !model.splitSegmentIds.has(s.segmentId))
        .sort((x, y) => Number(y.pedestrian) - Number(x.pedestrian))
        .map((s) => ({ id: s.segmentId, d: d(s.points), width: s.width, pedestrian: s.pedestrian })),
      carriageways: model.carriageways.map((c) => ({ id: c.id, d: d(c.points, c.closed) })),
      pizarroAngle: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI,
    }
  }, [model])

  /** Grosor en metros, pero nunca más fino que minPx píxeles en pantalla. */
  const w = (meters: number, minPx = 0) => Math.max(meters, minPx / scale)
  const px = (pixels: number) => pixels / scale

  // De lejos, los atrios y plazuelas muy chicas parecerían manchas: aparecen al acercarse.
  const hiddenAreaIds = zoomedIn
    ? []
    : paths.areas.filter((a) => (a.kind === 'square' && a.size < 2000) || (a.kind === 'park' && a.size < 500)).map((a) => a.id)
  const isHidden = (id: string) => hiddenAreaIds.some((h) => id === h || id.startsWith(`${h}-`))
  const areaFill = {
    park: MAP_STYLE.park, square: MAP_STYLE.squareFloor, median: MAP_STYLE.median, grass: MAP_STYLE.grass,
    fountain: MAP_STYLE.fountain, monument: MAP_STYLE.monument,
  }
  const areaOrder = ['park', 'square', 'median', 'grass', 'fountain', 'monument'] as const
  const blockStroke = WIDTHS.blockCorner * 2
  /** Tamaño del dibujo de adoquines (en metros): 3 m de cerca; de lejos, al menos 5 px. */
  const cobble = Math.max(3, px(5))

  return (
    <>
      <defs>
        {/* Adoquines del Pizarro peatonal, alineados con la calle. Cada adoquín mide 1,5 m,
            pero de lejos se agrandan (nunca menos de ~2,5 px) para que se sigan viendo. */}
        <pattern
          id="adoquin" width={3} height={3} patternUnits="userSpaceOnUse"
          patternTransform={`rotate(${paths.pizarroAngle.toFixed(1)}) scale(${(cobble / 3).toFixed(3)})`}
        >
          <rect width={3} height={3} fill={MAP_STYLE.pedestrian} />
          <path d="M 0 0.2 H 3 M 0 1.7 H 3 M 0.2 0.2 V 1.7 M 1.7 1.7 V 3.2" stroke={MAP_STYLE.pedestrianLine} strokeWidth={0.32} />
        </pattern>
      </defs>
      {references && paths.refOutside.map((a) => <path key={`referencia-${a.id}`} d={a.d} fill={MAP_STYLE.outsideArea} />)}
      {context && (
        <g>
          <path d={paths.minor} fill="none" stroke={MAP_STYLE.outsideMinor} strokeWidth={w(7, 1)} strokeLinecap="round" strokeLinejoin="round" />
          <path d={paths.major} fill="none" stroke={MAP_STYLE.outsideStreet} strokeWidth={w(13, 1.5)} strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
      {paths.median && <path d={paths.median} fill={MAP_STYLE.median} fillRule="evenodd" />}
      {paths.blocks.map((b) => {
        const color = b.isSquare ? MAP_STYLE.squareFloor : MAP_STYLE.block
        return <path key={b.id} d={b.d} fill={color} stroke={color} strokeWidth={blockStroke} strokeLinejoin="round" />
      })}
      {buildings &&
        paths.buildings.map((b) => (
          <path
            key={`edificio-${b.id}`} d={b.d} fill={MAP_STYLE.building}
            stroke={zoomedIn ? MAP_STYLE.buildingEdge : 'none'} strokeWidth={px(1.2)} strokeDasharray={`${px(4)} ${px(3)}`}
          />
        ))}
      {references &&
        paths.refInside.map((r) => (
          <path
            key={`referencia-${r.id}`} d={r.d} fill={MAP_STYLE.referenceBuilding}
            stroke={zoomedIn ? MAP_STYLE.buildingEdge : 'none'} strokeWidth={px(1)} strokeOpacity={0.6}
          />
        ))}
      {areaOrder.flatMap((kind) =>
        paths.areas
          .filter((a) => a.kind === kind && !isHidden(a.id))
          .map((a) => (
            <path
              key={a.id} d={a.d} fill={areaFill[kind]}
              stroke={kind === 'monument' ? MAP_STYLE.icon : kind === 'fountain' ? '#5b9ab8' : 'none'}
              strokeWidth={kind === 'monument' || kind === 'fountain' ? w(0.5, 0.8) : 0}
            />
          )),
      )}
      {zoomedIn && (
        <path d={paths.footways} fill="none" stroke={MAP_STYLE.footway} strokeWidth={w(1.8, 1)} strokeLinecap="round" strokeLinejoin="round" />
      )}
      {paths.entries.map((e) => (
        <path key={`entrada-${e.id}`} d={e.d} stroke={MAP_STYLE.street} strokeWidth={WIDTHS.entry} strokeLinecap="butt" />
      ))}
      {paths.streets.map((s) => (
        <g key={`calle-${s.id}`}>
          <path
            d={s.d} stroke={s.pedestrian ? 'url(#adoquin)' : MAP_STYLE.street}
            strokeWidth={s.width} strokeLinecap={s.pedestrian ? 'butt' : 'round'}
          />
        </g>
      ))}
      {paths.carriageways.map((c) => (
        <path
          key={`calzada-${c.id}`} d={c.d} fill="none" stroke={MAP_STYLE.street}
          strokeWidth={WIDTHS.carriageway} strokeLinejoin="round" strokeLinecap="round"
        />
      ))}
      {references &&
        paths.wallRemains.map((r) => (
          <path
            key={`muralla-${r.id}`} d={r.d} fill={MAP_STYLE.wallRemain}
            stroke={MAP_STYLE.wallRemain} strokeWidth={w(1, 2.5)} strokeLinejoin="round"
          />
        ))}
    </>
  )
})

interface HighlightProps {
  model: CityMapModel
  target: MapTarget | null
  scale: number
}

/** Lo seleccionado, resaltado en amarillo (también en metros, debajo de nombres y flechas). */
export const Highlight = memo(function Highlight({ model, target, scale }: HighlightProps) {
  if (!target) return null
  const px = (pixels: number) => pixels / scale
  const glow = (key: string, path: string, width: number, closed = false): ReactNode => (
    <g key={key}>
      <path d={path} fill="none" stroke={MAP_STYLE.highlightEdge} strokeWidth={width + px(4)} strokeLinecap="round" strokeLinejoin="round" />
      <path d={path} fill={closed ? MAP_STYLE.highlightFill : 'none'} stroke={MAP_STYLE.highlight} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
    </g>
  )
  if (target.kind === 'street') {
    const lines = model.labelCandidates.filter((c) => c.streetId === target.id).map((c) => d(c.points)).join('')
    const ring = model.carriageways.filter((c) => c.closed && c.streetId === target.id)
    if (ring.length) return <g>{ring.map((c) => glow(c.id, d(c.points, true), Math.max(WIDTHS.carriageway * 0.7, px(4))))}</g>
    return glow('calle', lines, Math.max(WIDTHS.street * 0.55, px(5)))
  }
  if (target.kind === 'landmark') {
    const l = model.landmarks.find((x) => x.id === target.id)
    if (l?.path) return glow('paseo', d(l.path), Math.max(WIDTHS.pedestrian * 0.8, px(5)))
    if (!l || l.footprint.length < 3) return null
    return glow('manzana', d(l.footprint, true), px(3), true)
  }
  if (target.kind === 'block') {
    const b = model.blocks.find((x) => x.id === target.id)
    if (!b || b.points.length < 3) return null
    return glow('manzana', d(b.points, true), px(3), true)
  }
  if (target.kind === 'corner') {
    const c = model.corners.find((x) => x.id === target.id)
    if (!c) return null
    return (
      <g>
        <circle cx={c.at.x} cy={c.at.y} r={Math.max(9, px(13))} fill={MAP_STYLE.highlightFill} stroke={MAP_STYLE.highlightEdge} strokeWidth={px(5)} />
        <circle cx={c.at.x} cy={c.at.y} r={Math.max(9, px(13))} fill="none" stroke={MAP_STYLE.highlight} strokeWidth={px(3)} />
      </g>
    )
  }
  if (target.kind === 'reference') {
    const r = model.references.find((x) => x.id === target.id)
    if (!r) return null
    if (r.points) return glow('referencia', d(r.points, true), px(3), true)
    return (
      <g>
        <circle cx={r.at.x} cy={r.at.y} r={Math.max(9, px(14))} fill={MAP_STYLE.highlightFill} stroke={MAP_STYLE.highlight} strokeWidth={px(3)} />
      </g>
    )
  }
  if (target.kind === 'access') {
    // El acceso: el tramo de la vía que se aleja de la Av. España.
    const a = model.accesses.find((x) => x.id === target.id)
    return a ? glow('acceso', d([a.from, a.to]), Math.max(WIDTHS.street * 0.5, px(5))) : null
  }
  const e = model.entries.find((x) => x.id === target.id)
  return e ? glow('entrada', d([e.from, e.to]), Math.max(WIDTHS.entry * 0.5, px(5))) : null
})
