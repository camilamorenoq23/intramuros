import type { ReactNode } from 'react'
import type { Street } from '../data/types.ts'
import type { CityMapModel, LabelCandidate, Pt } from '../logic/cityMap.ts'
import { centroid, dist, polygonArea, WIDTHS } from '../logic/cityMap.ts'
import { readableAngle, toScreen, type MapView } from '../logic/mapView.ts'
import { glyphFor, ICON_NAVY } from './glyphs.ts'
import { GlyphIcon } from './mapIcons.tsx'
import TrafficLayer from './TrafficLayer.tsx'

// Mapa "Explorar" (Fase 2): dibuja el modelo del mapa (en metros) en píxeles,
// según la cámara (giro + acercamiento). Las líneas y manzanas crecen con el
// acercamiento; los textos, íconos y flechas mantienen un tamaño legible.
// Capas, de abajo hacia arriba: fondo, manzanas, áreas verdes, calles, flechas,
// lugares y nombres.

const MAP_STYLE = {
  background: '#f4ecdf',
  street: '#fdfaf3',
  pedestrian: '#e2bf82',
  pedestrianLine: '#b88d4a',
  block: '#a32f2a',
  squareFloor: '#efe4cc',
  grass: '#86b96a',
  park: '#a4cd85',
  median: '#d6d9b3',
  monument: '#ddd1b8',
  fountain: '#8fc6df',
  footway: '#f8f2e2',
  arrow: '#1d1d1f',
  text: '#17171a',
  entryText: '#5d4c3b',
  icon: ICON_NAVY,
  labelBox: '#ffffff',
  building: '#c4574e',
  buildingEdge: '#f0d2cc',
  areaText: '#3f6b2f',
  outsideStreet: '#faf6ee',
  outsideMinor: '#f8f2e7',
  outsideArea: '#e9dfcc',
  outsideText: '#a8977f',
}

const FONT = "'Segoe UI', Inter, Roboto, 'Helvetica Neue', Arial, sans-serif"

/** Rectángulo de pantalla reservado para otra cosa (brújula, crédito de OSM). */
export interface ScreenRect {
  x: number
  y: number
  width: number
  height: number
}

interface CityMapProps {
  model: CityMapModel
  view: MapView
  streets: Street[]
  /** Zonas tapadas por botones o textos encima del mapa: ahí no se ponen nombres ni flechas. */
  reserved?: ScreenRect[]
  /** Capa de tránsito animado (puntitos que avanzan en el sentido de cada calle). */
  traffic?: boolean
}

// ── Espacios ocupados (para que nada se encime) ───────────────────
/** Rectángulo girado: centro, medio ancho, medio alto y ángulo (radianes). */
interface Box {
  cx: number
  cy: number
  hw: number
  hh: number
  angle: number
}

function boxesOverlap(a: Box, b: Box): boolean {
  // Prueba de los ejes separadores: si en algún eje no se tocan, no se encuentran.
  const axes = [a.angle, a.angle + Math.PI / 2, b.angle, b.angle + Math.PI / 2]
  for (const t of axes) {
    const [ux, uy] = [Math.cos(t), Math.sin(t)]
    const project = (box: Box) => {
      const c = box.cx * ux + box.cy * uy
      const r =
        box.hw * Math.abs(Math.cos(box.angle) * ux + Math.sin(box.angle) * uy) +
        box.hh * Math.abs(-Math.sin(box.angle) * ux + Math.cos(box.angle) * uy)
      return [c - r, c + r]
    }
    const [a0, a1] = project(a)
    const [b0, b1] = project(b)
    if (a1 < b0 || b1 < a0) return false
  }
  return true
}

class Occupancy {
  private boxes: Box[] = []
  collides(box: Box) {
    return this.boxes.some((b) => boxesOverlap(b, box))
  }
  add(box: Box) {
    this.boxes.push(box)
  }
}

// ── Ayudas de líneas en pantalla ──────────────────────────────────
const d = (pts: Pt[], close = false) =>
  pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('') + (close ? 'Z' : '')

function lengthOf(pts: Pt[]): number {
  let s = 0
  for (let i = 0; i + 1 < pts.length; i++) s += dist(pts[i], pts[i + 1])
  return s
}

/** Punto y dirección a cierta distancia del inicio de una línea. */
function pointAt(pts: Pt[], s: number): { p: Pt; dir: Pt } {
  for (let i = 0; i + 1 < pts.length; i++) {
    const len = dist(pts[i], pts[i + 1])
    if (s <= len || i === pts.length - 2) {
      const t = len ? Math.min(1, Math.max(0, s / len)) : 0
      const [a, b] = [pts[i], pts[i + 1]]
      return {
        p: { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) },
        dir: { x: (b.x - a.x) / (len || 1), y: (b.y - a.y) / (len || 1) },
      }
    }
    s -= len
  }
  return { p: pts[0], dir: { x: 1, y: 0 } }
}

/** Parte de una línea entre dos distancias desde su inicio. */
function subLine(pts: Pt[], s0: number, s1: number): Pt[] {
  const out = [pointAt(pts, s0).p]
  let acc = 0
  for (let i = 0; i + 1 < pts.length; i++) {
    acc += dist(pts[i], pts[i + 1])
    if (acc > s0 && acc < s1) out.push(pts[i + 1])
  }
  out.push(pointAt(pts, s1).p)
  return out
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))
/** Ancho aproximado de un texto en mayúsculas y negrita. */
const textWidth = (text: string, size: number, spacing: number) => text.length * (size * 0.7 + spacing)

/** Parte un nombre largo en dos líneas, por el espacio más cercano al medio. */
function splitName(name: string): string[] {
  if (name.length <= 13 || !name.includes(' ')) return [name]
  const spaces = [...name].flatMap((c, i) => (c === ' ' ? [i] : []))
  const cut = spaces.reduce((b, i) => (Math.abs(i - name.length / 2) < Math.abs(b - name.length / 2) ? i : b))
  return [name.slice(0, cut), name.slice(cut + 1)]
}

function CityMap({ model, view, streets, reserved = [], traffic = false }: CityMapProps) {
  const S = (p: Pt) => toScreen(view, p)
  const px = (meters: number) => meters * view.scale
  const { width, height } = view
  const inView = (p: Pt, margin = 0) =>
    p.x >= margin && p.y >= margin && p.x <= width - margin && p.y <= height - margin

  // Tamaños en pantalla: crecen un poco con el acercamiento, con límites.
  const zoomedIn = view.scale >= 0.9
  const streetFont = clamp(7.5 + view.scale * 6, 9, 15)
  const letterSpacing = streetFont * 0.06
  const iconRadius = clamp(view.scale * 14, 5.5, 13)
  const arrowSize = clamp(view.scale * 9, 6, 12)
  const labelFont = clamp(6 + view.scale * 3, 9, 11)

  const occupied = new Occupancy()
  // Solo los textos y zonas reservadas (para el segundo intento de los nombres de calles).
  const textsOnly = new Occupancy()
  for (const r of reserved) {
    const box = { cx: r.x + r.width / 2, cy: r.y + r.height / 2, hw: r.width / 2, hh: r.height / 2, angle: 0 }
    occupied.add(box)
    textsOnly.add(box)
  }
  const streetName = new Map(streets.map((s) => [s.id, s.name.toUpperCase()]))

  // ── 1-4. Formas: fondo, manzanas, áreas, calles ─────────────────
  const shapes: ReactNode[] = []
  const blockStroke = px(WIDTHS.blockCorner * 2)
  // 0. Contexto exterior, muy tenue: referencias grandes y calles de afuera.
  for (const a of model.contextAreas) {
    shapes.push(<path key={`ref-${a.id}`} d={d(a.points.map(S), true)} fill={MAP_STYLE.outsideArea} />)
  }
  const minorPaths = model.contextLines.filter((c) => c.rank === 'minor').map((c) => d(c.points.map(S))).join('')
  const majorPaths = model.contextLines.filter((c) => c.rank === 'major').map((c) => d(c.points.map(S))).join('')
  shapes.push(
    <path key="afuera-menores" d={minorPaths} fill="none" stroke={MAP_STYLE.outsideMinor} strokeWidth={Math.max(1, px(7))} strokeLinecap="round" strokeLinejoin="round" />,
    <path key="afuera-mayores" d={majorPaths} fill="none" stroke={MAP_STYLE.outsideStreet} strokeWidth={Math.max(1.5, px(13))} strokeLinecap="round" strokeLinejoin="round" />,
  )
  if (model.median) {
    shapes.push(
      <path
        key="berma"
        d={d(model.median.outer.map(S), true) + d(model.median.inner.map(S), true)}
        fill={MAP_STYLE.median} fillRule="evenodd"
      />,
    )
  }
  for (const b of model.blocks) {
    const color = b.isSquare ? MAP_STYLE.squareFloor : MAP_STYLE.block
    shapes.push(
      <path
        key={b.id} d={d(b.points.map(S), true)}
        fill={color} stroke={color} strokeWidth={blockStroke} strokeLinejoin="round"
      />,
    )
  }
  // Edificios de los lugares: rojo más claro dentro de su manzana (borde punteado al acercarse).
  for (const b of model.buildings) {
    shapes.push(
      <path
        key={`edificio-${b.landmarkId}`} d={d(b.points.map(S), true)} fill={MAP_STYLE.building}
        stroke={zoomedIn ? MAP_STYLE.buildingEdge : 'none'} strokeWidth={1.2} strokeDasharray="4 3"
      />,
    )
  }
  // De lejos, los atrios y plazuelas muy chicas parecerían manchas: aparecen al acercarse.
  const tooSmall = (a: CityMapModel['areas'][number]) =>
    (a.kind === 'square' && polygonArea(a.points) < 2000) || (a.kind === 'park' && polygonArea(a.points) < 500)
  const hiddenAreaIds = zoomedIn ? [] : model.areas.filter(tooSmall).map((a) => a.id)
  const isHidden = (id: string) => hiddenAreaIds.some((h) => id === h || id.startsWith(`${h}-`))
  const areaOrder = ['park', 'square', 'median', 'grass', 'fountain', 'monument'] as const
  for (const kind of areaOrder) {
    for (const a of model.areas.filter((x) => x.kind === kind && !isHidden(x.id))) {
      const fill = {
        park: MAP_STYLE.park, square: MAP_STYLE.squareFloor, median: MAP_STYLE.median,
        grass: MAP_STYLE.grass, fountain: MAP_STYLE.fountain, monument: MAP_STYLE.monument,
      }[kind]
      shapes.push(
        <path
          key={a.id} d={d(a.points.map(S), true)} fill={fill}
          stroke={kind === 'monument' ? MAP_STYLE.icon : kind === 'fountain' ? '#5b9ab8' : 'none'}
          strokeWidth={kind === 'monument' || kind === 'fountain' ? Math.max(0.8, px(0.5)) : 0}
        />,
      )
    }
  }
  if (zoomedIn) {
    for (const [i, f] of model.footways.entries()) {
      shapes.push(
        <path
          key={`camino-${i}`} d={d(f.map(S))} fill="none" stroke={MAP_STYLE.footway}
          strokeWidth={Math.max(1, px(1.8))} strokeLinecap="round" strokeLinejoin="round"
        />,
      )
    }
  }
  // Entradas (avenidas que salen del óvalo).
  for (const e of model.entries) {
    shapes.push(
      <path
        key={`entrada-${e.id}`} d={d([S(e.from), S(e.to)])}
        stroke={MAP_STYLE.street} strokeWidth={px(WIDTHS.entry)} strokeLinecap="butt"
      />,
    )
  }
  // Calles: primero las peatonales; encima las vehiculares (los autos cruzan Pizarro).
  const visibleStreets = model.streets.filter((s) => !s.hidden && !model.splitSegmentIds.has(s.segmentId))
  for (const s of [...visibleStreets].sort((a, b) => Number(b.pedestrian) - Number(a.pedestrian))) {
    const pts = s.points.map(S)
    shapes.push(
      <path
        key={`calle-${s.segmentId}`} d={d(pts)}
        stroke={s.pedestrian ? (zoomedIn ? 'url(#adoquin)' : MAP_STYLE.pedestrian) : MAP_STYLE.street}
        strokeWidth={px(s.width)} strokeLinecap={s.pedestrian ? 'butt' : 'round'}
      />,
    )
    if (s.pedestrian && !zoomedIn) {
      // De lejos, una línea punteada al medio la distingue de las calles con autos.
      shapes.push(
        <path
          key={`linea-${s.segmentId}`} d={d(pts)} stroke={MAP_STYLE.pedestrianLine}
          strokeWidth={Math.max(0.8, px(1.6))} strokeDasharray={`${Math.max(2, px(5))} ${Math.max(2, px(4))}`}
        />,
      )
    }
  }
  // Calzadas dobles: Av. España (dos vueltas) y Gamarra (junto al jardín).
  for (const c of model.carriageways) {
    shapes.push(
      <path
        key={`calzada-${c.id}`} d={d(c.points.map(S), c.closed)} fill="none"
        stroke={MAP_STYLE.street} strokeWidth={px(WIDTHS.carriageway)}
        strokeLinejoin="round" strokeLinecap="round"
      />,
    )
  }

  // ── 6. Lugares (íconos): ocupan su espacio primero ──────────────
  const landmarkSpots = model.landmarks
    .map((l) => ({ ...l, s: S(l.at) }))
    .filter((l) => inView(l.s, -iconRadius))
  for (const l of landmarkSpots) {
    occupied.add({ cx: l.s.x, cy: l.s.y, hw: iconRadius + 1, hh: iconRadius + 1, angle: 0 })
  }

  // Nombres de las entradas (avenidas de afuera), junto a su extremo. Van antes que los
  // nombres de calles porque tienen menos lugares posibles.
  const entryLabels: ReactNode[] = []
  const entryFont = streetFont * 0.85
  for (const e of model.entries) {
    const [a, b] = [S(e.from), S(e.to)]
    const len = dist(a, b)
    const text = e.name.toUpperCase()
    const textLen = textWidth(text, entryFont, 0)
    const t = Math.max(0.55, 1 - (textLen / 2 + 6) / len)
    const at = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
    const angleDeg = readableAngle(b.x - a.x, b.y - a.y)
    const box: Box = { cx: at.x, cy: at.y, hw: textLen / 2, hh: entryFont * 0.6, angle: (angleDeg * Math.PI) / 180 }
    // El nombre tiene que caber entero en la pantalla.
    const [ux, uy] = [((b.x - a.x) / len) * (textLen / 2), ((b.y - a.y) / len) * (textLen / 2)]
    const fits = [{ x: at.x - ux, y: at.y - uy }, { x: at.x + ux, y: at.y + uy }].every((p) => inView(p, 4))
    if (!fits || occupied.collides(box)) continue
    occupied.add(box)
    textsOnly.add(box)
    entryLabels.push(
      <text
        key={`entrada-nombre-${e.id}`} x={at.x} y={at.y}
        transform={`rotate(${angleDeg.toFixed(2)} ${at.x.toFixed(1)} ${at.y.toFixed(1)})`}
        textAnchor="middle" dominantBaseline="central"
        fontFamily={FONT} fontSize={entryFont} fontWeight={700}
        fill={MAP_STYLE.entryText} stroke={MAP_STYLE.street} strokeWidth={3} paintOrder="stroke"
      >
        {text}
      </text>,
    )
  }

  // ── 7. Nombres de calles ────────────────────────────────────────
  const labels: ReactNode[] = []
  const placedLabels: { streetId: string; at: Pt; box: Box }[] = []
  const byStreet = new Map<string, LabelCandidate[]>()
  for (const c of model.labelCandidates) byStreet.set(c.streetId, [...(byStreet.get(c.streetId) ?? []), c])
  const isRingStreet = (id: string) => streets.find((s) => s.id === id)?.axis === 'ring'

  // Orden: primero los nombres más largos (tienen menos lugares donde caber); la Av. España al final.
  const labelOrder = [...byStreet].sort(([x], [y]) => {
    const key = (id: string) => (isRingStreet(id) ? -1 : (streetName.get(id) ?? id).length)
    return key(y) - key(x)
  })
  for (const [streetId, own] of labelOrder) {
    const text = streetName.get(streetId) ?? streetId
    const textLen = textWidth(text, streetFont, letterSpacing)
    const pad = streetFont * 0.6
    const ring = isRingStreet(streetId)
    const maxLabels = zoomedIn ? 3 : ring ? 2 : 1
    const minRepeat = zoomedIn ? Math.max(width, height) * 0.45 : Math.min(width, height) * 0.55
    // Tramos continuos: cuadras seguidas de la misma calle donde se puede poner nombre.
    const runs: { segs: LabelCandidate[]; pts: Pt[]; ends: number[] }[] = []
    for (const c of own) {
      const last = runs.at(-1)
      if (!c.usable) {
        runs.push({ segs: [], pts: [], ends: [] })
        continue
      }
      const pts = c.points.map(S)
      if (last && last.segs.length && last.segs.at(-1)!.to === c.from) {
        last.pts.push(...pts.slice(1))
        last.segs.push(c)
      } else {
        runs.push({ segs: [c], pts, ends: [] })
      }
      const run = runs.at(-1)!
      run.ends.push(lengthOf(run.pts))
    }
    // Lugares posibles: el nombre se desliza a lo largo de cada tramo, de 12 en 12 px.
    const half = textLen / 2 + pad
    const screenCenter = { x: width / 2, y: height / 2 }
    const spots: { run: (typeof runs)[number]; s: number; score: number }[] = []
    for (const run of runs) {
      const len = run.ends.at(-1) ?? 0
      for (let at = half; at <= len - half; at += 12) {
        // Preferencia: el medio de la calle (o el centro de la pantalla, si está acercado).
        const score = zoomedIn ? dist(pointAt(run.pts, at).p, screenCenter) : ring ? at : Math.abs(at - len / 2)
        spots.push({ run, s: at, score })
      }
    }
    let count = 0
    spots.sort((x, y) => x.score - y.score)
    // Primer intento: sin tapar nada. Segundo intento (si la calle quedó sin nombre):
    // puede pasar por encima de un ícono o una flecha, pero nunca de otro texto.
    for (const strict of [true, false]) {
      if (!strict && count > 0) break
      for (const spot of spots) {
        if (count >= maxLabels) break
        const { run, s: at } = spot
        const { p: mid } = pointAt(run.pts, at)
        if (!inView(mid, textLen / 2 + 4)) continue
        // Dirección del texto: la cuerda entre sus extremos, para que se lea derecho.
        const a = pointAt(run.pts, at - textLen / 2).p
        const b = pointAt(run.pts, at + textLen / 2).p
        const angleDeg = readableAngle(b.x - a.x, b.y - a.y)
        const box: Box = {
          cx: mid.x, cy: mid.y, hw: textLen / 2 + 3, hh: streetFont * 0.62, angle: (angleDeg * Math.PI) / 180,
        }
        if ((strict ? occupied : textsOnly).collides(box)) continue
        if (placedLabels.some((l) => l.streetId === streetId && dist(l.at, mid) < minRepeat)) continue
        occupied.add(box)
        textsOnly.add(box)
        placedLabels.push({ streetId, at: mid, box })
        count++
        // Si la calle es curva (anillo), el texto sigue la curva; si no, va recto.
        if (ring) {
          // Se recorre la línea en el sentido en que el texto se lee derecho.
          const forward = Math.abs(angleDeg - (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI) < 1
          const piece = subLine(run.pts, at - half, at + half)
          const path = forward ? piece : [...piece].reverse()
          const id = `ruta-${streetId}-${count}`
          labels.push(
            <g key={id}>
              <path id={id} d={d(path)} fill="none" />
              <text
                fontFamily={FONT} fontSize={streetFont} fontWeight={800} letterSpacing={letterSpacing}
                fill={MAP_STYLE.text} stroke={MAP_STYLE.street} strokeWidth={3} paintOrder="stroke"
                dominantBaseline="central"
              >
                <textPath href={`#${id}`} startOffset="50%" textAnchor="middle">{text}</textPath>
              </text>
            </g>,
          )
        } else {
          labels.push(
            <text
              key={`nombre-${streetId}-${count}`} x={mid.x} y={mid.y}
              transform={`rotate(${angleDeg.toFixed(2)} ${mid.x.toFixed(1)} ${mid.y.toFixed(1)})`}
              textAnchor="middle" dominantBaseline="central"
              fontFamily={FONT} fontSize={streetFont} fontWeight={800} letterSpacing={letterSpacing}
              fill={MAP_STYLE.text} stroke={MAP_STYLE.street} strokeWidth={3} paintOrder="stroke"
            >
              {text}
            </text>,
          )
        }
      }
    }
  }

  // ── 5. Flechas de sentido ───────────────────────────────────────
  const arrows: ReactNode[] = []
  const arrowPath = (s: number) =>
    `M ${0.55 * s} 0 L ${-0.45 * s} ${-0.45 * s} L ${-0.2 * s} 0 L ${-0.45 * s} ${0.45 * s} Z`
  const doubleArrowPath = (s: number) =>
    `M ${0.9 * s} 0 L ${0.2 * s} ${-0.4 * s} L ${0.2 * s} ${0.4 * s} Z M ${-0.9 * s} 0 L ${-0.2 * s} ${-0.4 * s} L ${-0.2 * s} ${0.4 * s} Z`
  /** Intenta poner una flecha en alguno de los lugares candidatos (t = fracción de la línea). */
  const tryArrow = (key: string, pts: Pt[], ts: number[], double = false) => {
    const len = lengthOf(pts)
    for (const t of ts) {
      if (t * len < arrowSize || (1 - t) * len < arrowSize) continue
      const { p, dir } = pointAt(pts, t * len)
      if (!inView(p, arrowSize)) continue
      const angle = Math.atan2(dir.y, dir.x)
      const half = double ? arrowSize * 0.95 : arrowSize * 0.55
      const box: Box = { cx: p.x, cy: p.y, hw: half, hh: arrowSize * 0.45, angle }
      if (occupied.collides(box)) continue
      occupied.add(box)
      arrows.push(
        <path
          key={key} d={double ? doubleArrowPath(arrowSize * 0.8) : arrowPath(arrowSize)}
          fill={MAP_STYLE.arrow}
          transform={`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${((angle * 180) / Math.PI).toFixed(1)})`}
        />,
      )
      return
    }
  }
  const minArrowLength = Math.max(22, arrowSize * 3.2)
  for (const s of visibleStreets) {
    if (s.pedestrian) continue
    const pts = s.points.map(S)
    const len = lengthOf(pts)
    // Las cuadras muy cortas no llevan flecha (taparían la esquina).
    if (len < minArrowLength) continue
    if (s.flow === 'twoway') {
      tryArrow(`flecha-${s.segmentId}`, pts, [0.5, 0.35, 0.65], true)
      continue
    }
    // Si el nombre de la calle ocupa el medio, la flecha busca otro lugar libre de la cuadra.
    tryArrow(`flecha-${s.segmentId}`, pts, [0.5, 0.35, 0.65, 0.22, 0.78, 0.12, 0.88])
  }
  // Cuadras con dos calzadas (Gamarra): una flecha por calzada si hay espacio; si no, flecha doble.
  for (const segId of model.splitSegmentIds) {
    const own = model.carriageways.filter((c) => !c.closed && model.streets.find((s) => s.segmentId === segId)?.streetId === c.streetId)
    const middleOf = (pts: Pt[]) => pointAt(pts, lengthOf(pts) / 2).p
    const separated =
      own.length >= 2 && dist(middleOf(own[0].points.map(S)), middleOf(own[1].points.map(S))) > arrowSize * 2.2
    if (separated) {
      own.forEach((c) => tryArrow(`flecha-${c.id}`, c.points.map(S), [0.5, 0.4, 0.6]))
    } else {
      const s = model.streets.find((x) => x.segmentId === segId)!
      const pts = s.points.map(S)
      if (lengthOf(pts) >= minArrowLength) tryArrow(`flecha-${segId}`, pts, [0.5, 0.35, 0.65], true)
    }
  }
  // Av. España: flechas en cada calzada cuando ya se distinguen las dos (acercado).
  if (px(9) >= arrowSize * 1.6) {
    for (const c of model.carriageways.filter((x) => x.closed)) {
      const pts = c.points.map(S)
      const len = lengthOf(pts)
      const step = Math.max(width, height) * 0.35
      for (let s = step / 2, i = 0; s < len; s += step, i++) tryArrow(`flecha-${c.id}-${i}`, pts, [s / len])
    }
  }

  // ── 6b. Íconos y nombres de lugares ─────────────────────────────
  const icons: ReactNode[] = landmarkSpots.map((l) => (
    <g key={`lugar-${l.id}`}>
      <title>{l.name}</title>
      <GlyphIcon glyph={glyphFor(l.id, l.category)} x={l.s.x} y={l.s.y} radius={iconRadius} />
    </g>
  ))
  const landmarkLabels: ReactNode[] = []
  if (zoomedIn) {
    for (const l of landmarkSpots) {
      const lines = splitName(l.name.toUpperCase())
      const lineHeight = labelFont * 1.15
      const w = Math.max(...lines.map((t) => textWidth(t, labelFont, 0))) + 8
      const h = lines.length * lineHeight + 4
      const gap = iconRadius + 4
      const options = [
        { x: l.s.x + gap + w / 2, y: l.s.y },
        { x: l.s.x - gap - w / 2, y: l.s.y },
        { x: l.s.x, y: l.s.y + gap + h / 2 },
        { x: l.s.x, y: l.s.y - gap - h / 2 },
        { x: l.s.x + gap + w / 2, y: l.s.y + h / 2 },
        { x: l.s.x - gap - w / 2, y: l.s.y - h / 2 },
      ]
      const spot = options.find((o) => {
        const box: Box = { cx: o.x, cy: o.y, hw: w / 2 + 1, hh: h / 2 + 1, angle: 0 }
        // El recuadro tiene que caber entero en la pantalla.
        const inside = o.x - w / 2 >= 2 && o.x + w / 2 <= width - 2 && o.y - h / 2 >= 2 && o.y + h / 2 <= height - 2
        return inside && !occupied.collides(box)
      })
      if (!spot) continue
      occupied.add({ cx: spot.x, cy: spot.y, hw: w / 2 + 1, hh: h / 2 + 1, angle: 0 })
      landmarkLabels.push(
        <g key={`lugar-nombre-${l.id}`}>
          <rect
            x={spot.x - w / 2} y={spot.y - h / 2} width={w} height={h} rx={3}
            fill={MAP_STYLE.labelBox} stroke="#d8d2c4" strokeWidth={0.8}
          />
          {lines.map((t, i) => (
            <text
              key={i} x={spot.x} y={spot.y + (i - (lines.length - 1) / 2) * lineHeight}
              textAnchor="middle" dominantBaseline="central"
              fontFamily={FONT} fontSize={labelFont} fontWeight={700} fill={MAP_STYLE.icon}
            >
              {t}
            </text>
          ))}
        </g>,
      )
    }
  }

  // ── 8. Nombres de plazuelas (al acercarse) y referencias de afuera ──
  const areaTexts: ReactNode[] = []
  const placeText = (key: string, text: string, at: Pt, size: number, color: string, italic: boolean) => {
    const lines = splitName(text)
    const w = Math.max(...lines.map((t) => textWidth(t, size, 0))) * 0.92
    const h = lines.length * size * 1.15
    const box: Box = { cx: at.x, cy: at.y, hw: w / 2, hh: h / 2, angle: 0 }
    const inside = at.x - w / 2 >= 2 && at.x + w / 2 <= width - 2 && at.y - h / 2 >= 2 && at.y + h / 2 <= height - 2
    if (!inside || occupied.collides(box)) return
    occupied.add(box)
    areaTexts.push(
      <text
        key={key} x={at.x} y={at.y - ((lines.length - 1) / 2) * size * 1.15}
        textAnchor="middle" dominantBaseline="central"
        fontFamily={FONT} fontSize={size} fontWeight={700} fontStyle={italic ? 'italic' : 'normal'}
        fill={color} stroke={MAP_STYLE.street} strokeWidth={2.5} paintOrder="stroke"
      >
        {lines.map((t, i) => (
          <tspan key={i} x={at.x} dy={i ? size * 1.15 : 0}>{t}</tspan>
        ))}
      </text>,
    )
  }
  if (zoomedIn) {
    for (const a of model.areaLabels) placeText(`plazuela-${a.id}`, a.name, S(a.at), labelFont, MAP_STYLE.areaText, true)
  }
  for (const a of model.contextAreas) {
    placeText(`ref-nombre-${a.id}`, (a.name ?? '').toUpperCase(), S(centroid(a.points.slice(0, -1))), Math.max(9, streetFont * 0.85), MAP_STYLE.outsideText, false)
  }

  // Textura de adoquín para Pizarro peatonal (alineada con la calle).
  const pizarro = model.streets.find((s) => s.pedestrian)
  const pizarroAngle = pizarro
    ? (() => {
        const [a, b] = pizarro.points.map(S)
        return (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI
      })()
    : 0

  // Tres capas: el fondo no cambia; la del medio (tránsito) es la única que se
  // mueve; la de arriba tiene flechas, íconos y nombres. Separadas, el celular
  // solo redibuja la capa que se mueve.
  const layer = { position: 'absolute', inset: 0, display: 'block' } as const
  return (
    <div style={{ position: 'relative', width, height }}>
      <svg
        width={width} height={height} viewBox={`0 0 ${width} ${height}`}
        role="img" aria-label="Mapa del Centro Histórico de Trujillo"
        style={{ ...layer, background: MAP_STYLE.background }}
      >
        <defs>
          <pattern
            id="adoquin" width={8} height={8} patternUnits="userSpaceOnUse"
            patternTransform={`rotate(${pizarroAngle.toFixed(1)})`}
          >
            <rect width={8} height={8} fill={MAP_STYLE.pedestrian} />
            <path d="M 0 0.5 H 8 M 0 4.5 H 8 M 0.5 0.5 V 4.5 M 4.5 4.5 V 8.5" stroke="#c99f5d" strokeWidth={0.8} />
          </pattern>
        </defs>
        <g>{shapes}</g>
      </svg>
      {traffic && <TrafficLayer model={model} view={view} style={layer} />}
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={layer} aria-hidden="true">
        <g>{arrows}</g>
        <g>{areaTexts}</g>
        <g>{icons}</g>
        <g>{landmarkLabels}</g>
        <g>{entryLabels}</g>
        <g>{labels}</g>
      </svg>
    </div>
  )
}

export default CityMap
