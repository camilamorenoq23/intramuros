import type { ReactNode } from 'react'
import type { Street } from '../data/types.ts'
import type { CityMapModel, LabelCandidate, Pt } from '../logic/cityMap.ts'
import { ALL_PLACES_SCALE, centroid, dist, landmarkVisible, pointInPolygon, WIDTHS } from '../logic/cityMap.ts'
import { readableAngle, toScreen, type MapView } from '../logic/mapView.ts'
import { glyphFor } from './glyphs.ts'
import { GlyphIcon } from './mapIcons.tsx'
import { MAP_FONT as FONT, MAP_STYLE } from './mapStyle.ts'

// Capa de arriba del mapa: nombres de calles, flechas, íconos y nombres de lugares.
// Se calcula en PÍXELES para la cámara "asentada" (cuando el dedo se suelta),
// porque los textos deben quedar derechos y sin encimarse.
// Devuelve el dibujo y, además, dónde quedó cada nombre (para tocarlo en el modo
// fantasma) y qué entradas no cupieron (para mostrarlas en el borde).

/** Rectángulo de pantalla reservado para otra cosa (brújula, botones, panel). */
export interface ScreenRect {
  x: number
  y: number
  width: number
  height: number
}

/** Rectángulo girado: centro, medio ancho, medio alto y ángulo (radianes). */
export interface Box {
  cx: number
  cy: number
  hw: number
  hh: number
  angle: number
}

export interface OverlayOptions {
  streets: Street[]
  reserved: ScreenRect[]
  /** Parte de la pantalla que no tapa el panel (para las etiquetas del borde). */
  free: ScreenRect
  names: boolean
  arrows: boolean
  places: boolean
  ghost: boolean
  /** En modo fantasma: calles cuyo nombre ya se reveló. */
  revealed: ReadonlySet<string>
  selectedLandmarkId?: string
  /** Esquina seleccionada: ningún texto se pone encima de ella. */
  selectedCorner?: Pt
  /** Si viene, solo se escriben los nombres de estas calles (preguntas ya respondidas). */
  onlyNames?: ReadonlySet<string>
}

export interface EdgeChip {
  entryId: string
  name: string
  x: number
  y: number
  /** Hacia dónde está la avenida (grados de pantalla). */
  angleDeg: number
  /** En los bordes de los costados va vertical (de abajo hacia arriba), para no tapar el mapa. */
  vertical: boolean
}

export interface OverlayLayout {
  content: ReactNode
  /** Dónde quedó cada nombre de calle (sirve para tocar los espacios en blanco). */
  nameBoxes: { streetId: string; box: Box }[]
  edgeChips: EdgeChip[]
  /** Dónde quedó el nombre de cada entrada escrito sobre su avenida (para las pruebas). */
  entryBoxes: { entryId: string; box: Box }[]
}

// ── Espacios ocupados (para que nada se encime) ───────────────────
export function boxesOverlap(a: Box, b: Box): boolean {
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

/** ¿El punto está dentro del rectángulo girado (agrandado hasta tener al menos 44 px de alto)? */
export function pointInBox(p: Pt, box: Box): boolean {
  const [dx, dy] = [p.x - box.cx, p.y - box.cy]
  const [c, s] = [Math.cos(box.angle), Math.sin(box.angle)]
  return Math.abs(dx * c + dy * s) <= box.hw + 4 && Math.abs(-dx * s + dy * c) <= Math.max(box.hh, 22)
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
export const textWidth = (text: string, size: number, spacing: number) => text.length * (size * 0.7 + spacing)

/** Parte un nombre largo en dos líneas, por el espacio más cercano al medio. */
function splitName(name: string): string[] {
  if (name.length <= 13 || !name.includes(' ')) return [name]
  const spaces = [...name].flatMap((c, i) => (c === ' ' ? [i] : []))
  const cut = spaces.reduce((b, i) => (Math.abs(i - name.length / 2) < Math.abs(b - name.length / 2) ? i : b))
  return [name.slice(0, cut), name.slice(cut + 1)]
}

/** ¿Está dentro del rectángulo (con margen)? */
const inside = (p: Pt, r: ScreenRect, margin = 0) =>
  p.x >= r.x + margin && p.y >= r.y + margin && p.x <= r.x + r.width - margin && p.y <= r.y + r.height - margin

export function layoutOverlay(model: CityMapModel, view: MapView, o: OverlayOptions): OverlayLayout {
  const S = (p: Pt) => toScreen(view, p)
  const { width, height } = view
  const inView = (p: Pt, margin = 0) => p.x >= margin && p.y >= margin && p.x <= width - margin && p.y <= height - margin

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
  for (const r of o.reserved) {
    const box = { cx: r.x + r.width / 2, cy: r.y + r.height / 2, hw: r.width / 2, hh: r.height / 2, angle: 0 }
    occupied.add(box)
    textsOnly.add(box)
  }
  if (o.selectedCorner) {
    const c = S(o.selectedCorner)
    const box = { cx: c.x, cy: c.y, hw: 18, hh: 18, angle: 0 }
    occupied.add(box)
    textsOnly.add(box)
  }
  const streetName = new Map(o.streets.map((s) => [s.id, s.name.toUpperCase()]))
  const visibleStreets = model.streets.filter((s) => !s.hidden && !model.splitSegmentIds.has(s.segmentId))

  // ── Lugares (íconos): ocupan su espacio primero ─────────────────
  const landmarkSpots = o.places
    ? model.landmarks
        .filter((l) => landmarkVisible(l, view.scale, o.selectedLandmarkId))
        .map((l) => ({ ...l, s: S(l.at) }))
        .filter((l) => inView(l.s, -iconRadius))
    : []
  for (const l of landmarkSpots) occupied.add({ cx: l.s.x, cy: l.s.y, hw: iconRadius + 1, hh: iconRadius + 1, angle: 0 })

  // ── Nombres de las entradas (avenidas de afuera) ────────────────
  const entryLabels: ReactNode[] = []
  const edgeChips: EdgeChip[] = []
  const entryBoxes: OverlayLayout['entryBoxes'] = []
  const entryFont = streetFont * 0.85
  // Lo que una etiqueta del borde NUNCA puede tapar: botones, panel y otras etiquetas.
  const hard = new Occupancy()
  for (const r of o.reserved) hard.add({ cx: r.x + r.width / 2, cy: r.y + r.height / 2, hw: r.width / 2, hh: r.height / 2, angle: 0 })
  // Ningún nombre de entrada puede quedar encima del óvalo (taparía calles de adentro).
  const oval = model.ovalExtent.map(S)
  const onOval = (box: Box) => boxPoints(box).some((p) => pointInPolygon(p, oval))
  for (const e of model.entries) {
    const [a, b] = [S(e.from), S(e.to)]
    const len = dist(a, b)
    const text = e.name.toUpperCase()
    const textLen = textWidth(text, entryFont, 0)
    const angleDeg = readableAngle(b.x - a.x, b.y - a.y)
    const [ux, uy] = len ? [((b.x - a.x) / len) * (textLen / 2), ((b.y - a.y) / len) * (textLen / 2)] : [0, 0]
    // El nombre va sobre la avenida, cerca de su punta; si choca, prueba más adentro o más afuera.
    const base = Math.max(0.55, 1 - (textLen / 2 + 6) / Math.max(len, 1))
    let placed: { at: Pt; box: Box } | null = null
    // (Puede pasarse de la punta del tramo dibujado: queda sobre el fondo, junto a la avenida.)
    for (const t of [base, (base + 0.55) / 2, 0.55, Math.min(0.95, base + 0.1)]) {
      if (len < 1) break
      const at = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
      const box: Box = { cx: at.x, cy: at.y, hw: textLen / 2, hh: entryFont * 0.6, angle: (angleDeg * Math.PI) / 180 }
      // El nombre tiene que caber entero en la parte libre de la pantalla.
      const fits = [{ x: at.x - ux, y: at.y - uy }, { x: at.x + ux, y: at.y + uy }].every((p) => inside(p, o.free, 4) && inView(p, 4))
      if (fits && !occupied.collides(box) && !onOval(box)) {
        placed = { at, box }
        break
      }
    }
    if (!placed) {
      // No cupo: va como etiqueta en el borde. Con el mapa alejado se muestran las 8
      // (aunque su esquina quede fuera o debajo del panel); acercado, solo las que tienen
      // su esquina a la vista, para no llenar de etiquetas la calle que estás mirando.
      const rawChip = edgeChipFor(e.id, e.name, a, b, o.free, view.scale < ALL_PLACES_SCALE)
      // Si con el nombre completo no cabe en ningún borde, se prueba el nombre corto
      // ("Unión" en vez de "Jr. Unión"): la flecha ya dice que es una entrada.
      const shortName = e.name.replace(/^(Av|Jr)\.\s*/, '')
      const chip =
        rawChip &&
        (placeEdgeChip(rawChip, o.free, [hard, textsOnly, occupied], onOval) ??
          (shortName !== e.name ? placeEdgeChip({ ...rawChip, name: shortName }, o.free, [hard, textsOnly, occupied], onOval) : null))
      if (chip) {
        const [hw, hh] = chipHalfSize(chip)
        const chipBox: Box = { cx: chip.x, cy: chip.y, hw: hw + 2, hh: hh + 2, angle: 0 }
        hard.add(chipBox)
        occupied.add(chipBox)
        textsOnly.add(chipBox)
        edgeChips.push(chip)
      }
      continue
    }
    const { at, box } = placed
    entryBoxes.push({ entryId: e.id, box })
    occupied.add(box)
    textsOnly.add(box)
    hard.add(box)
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

  // ── Nombres de calles ───────────────────────────────────────────
  const labels: ReactNode[] = []
  const nameBoxes: OverlayLayout['nameBoxes'] = []
  if (o.names) {
    const placedLabels: { streetId: string; at: Pt }[] = []
    const byStreet = new Map<string, LabelCandidate[]>()
    for (const c of model.labelCandidates) byStreet.set(c.streetId, [...(byStreet.get(c.streetId) ?? []), c])
    const isRingStreet = (id: string) => o.streets.find((s) => s.id === id)?.axis === 'ring'

    // Orden: primero los nombres más largos (tienen menos lugares donde caber); la Av. España al final.
    const labelOrder = [...byStreet].sort(([x], [y]) => {
      const key = (id: string) => (isRingStreet(id) ? -1 : (streetName.get(id) ?? id).length)
      return key(y) - key(x)
    })
    for (const [streetId, own] of labelOrder) {
      if (o.onlyNames && !o.onlyNames.has(streetId)) continue
      const text = streetName.get(streetId) ?? streetId
      const textLen = textWidth(text, streetFont, letterSpacing)
      const pad = streetFont * 0.6
      const ring = isRingStreet(streetId)
      const maxLabels = zoomedIn ? 3 : ring ? 2 : 1
      const minRepeat = zoomedIn ? Math.max(width, height) * 0.45 : Math.min(width, height) * 0.55
      const hidden = o.ghost && !o.revealed.has(streetId)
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
      const screenCenter = { x: o.free.x + o.free.width / 2, y: o.free.y + o.free.height / 2 }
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
          placedLabels.push({ streetId, at: mid })
          nameBoxes.push({ streetId, box })
          count++
          const key = `nombre-${streetId}-${count}`
          if (hidden) {
            // Modo fantasma: un espacio en blanco del tamaño del nombre. Al tocarlo, se revela.
            labels.push(
              <rect
                key={key} x={mid.x - box.hw} y={mid.y - box.hh} width={box.hw * 2} height={box.hh * 2} rx={box.hh}
                transform={`rotate(${angleDeg.toFixed(2)} ${mid.x.toFixed(1)} ${mid.y.toFixed(1)})`}
                fill={MAP_STYLE.ghost} stroke={MAP_STYLE.ghostEdge} strokeWidth={1.2} strokeDasharray="4 3"
              />,
            )
          } else if (ring) {
            // En el anillo, el texto sigue la curva (recorrida en el sentido en que se lee derecho).
            const forward = Math.abs(angleDeg - (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI) < 1
            const piece = subLine(run.pts, at - half, at + half)
            const path = forward ? piece : [...piece].reverse()
            const id = `ruta-${streetId}-${count}`
            labels.push(
              <g key={key}>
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
                key={key} x={mid.x} y={mid.y}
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
  }

  // ── Flechas de sentido (giran con su calle) ─────────────────────
  const arrows: ReactNode[] = []
  if (o.arrows) {
    const arrowPath = (s: number) =>
      `M ${0.55 * s} 0 L ${-0.45 * s} ${-0.45 * s} L ${-0.2 * s} 0 L ${-0.45 * s} ${0.45 * s} Z`
    const doubleArrowPath = (s: number) =>
      `M ${0.9 * s} 0 L ${0.2 * s} ${-0.4 * s} L ${0.2 * s} ${0.4 * s} Z M ${-0.9 * s} 0 L ${-0.2 * s} ${-0.4 * s} L ${-0.2 * s} ${0.4 * s} Z`
    // Calzada interior de la Av. España en pantalla. Las flechas de las calles de adentro
    // deben quedar lejos de ella (media calzada + vereda + media flecha): antes, la flecha
    // doble del último tramo de Junín quedaba pegada a la avenida, junto al nombre
    // "Av. Vera Enríquez", y parecía una flecha suelta fuera del óvalo (al lado del estadio).
    const innerRing = model.median ? model.median.inner.map(S) : null
    const roadEdge = (WIDTHS.carriageway / 2 + WIDTHS.sidewalk) * view.scale
    const insideOval = (p: Pt, margin: number) => {
      if (!innerRing) return true
      if (!pointInPolygon(p, innerRing)) return false
      for (let i = 0; i < innerRing.length; i++) {
        if (distToSegment(p, innerRing[i], innerRing[(i + 1) % innerRing.length]) < margin) return false
      }
      return true
    }
    /** Intenta poner una flecha en alguno de los lugares candidatos (t = fracción de la línea). */
    const tryArrow = (key: string, pts: Pt[], ts: number[], double = false, inner = true) => {
      const len = lengthOf(pts)
      for (const t of ts) {
        if (t * len < arrowSize || (1 - t) * len < arrowSize) continue
        const { p, dir } = pointAt(pts, t * len)
        if (!inView(p, arrowSize)) continue
        if (inner && !insideOval(p, roadEdge + (double ? arrowSize * 0.95 : arrowSize * 0.55) + 2)) continue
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
      // Las cuadras muy cortas no llevan flecha (taparían la esquina).
      if (lengthOf(pts) < minArrowLength) continue
      if (s.flow === 'twoway') tryArrow(`flecha-${s.segmentId}`, pts, [0.5, 0.35, 0.65], true)
      // Si el nombre de la calle ocupa el medio, la flecha busca otro lugar libre de la cuadra.
      else tryArrow(`flecha-${s.segmentId}`, pts, [0.5, 0.35, 0.65, 0.22, 0.78, 0.12, 0.88])
    }
    // Cuadras con dos calzadas (Gamarra): una flecha por calzada si hay espacio; si no, flecha doble.
    for (const segId of model.splitSegmentIds) {
      const seg = model.streets.find((s) => s.segmentId === segId)!
      const own = model.carriageways.filter((c) => !c.closed && c.streetId === seg.streetId)
      const middleOf = (pts: Pt[]) => pointAt(pts, lengthOf(pts) / 2).p
      const separated =
        own.length >= 2 && dist(middleOf(own[0].points.map(S)), middleOf(own[1].points.map(S))) > arrowSize * 2.2
      if (separated) own.forEach((c) => tryArrow(`flecha-${c.id}`, c.points.map(S), [0.5, 0.4, 0.6]))
      else {
        const pts = seg.points.map(S)
        if (lengthOf(pts) >= minArrowLength) tryArrow(`flecha-${segId}`, pts, [0.5, 0.35, 0.65], true)
      }
    }
    // Av. España: flechas en cada calzada cuando ya se distinguen las dos (acercado).
    if (view.scale * 9 >= arrowSize * 1.6) {
      for (const c of model.carriageways.filter((x) => x.closed)) {
        const pts = c.points.map(S)
        const len = lengthOf(pts)
        const step = Math.max(width, height) * 0.35
        for (let s = step / 2, i = 0; s < len; s += step, i++) tryArrow(`flecha-${c.id}-${i}`, pts, [s / len], false, false)
      }
    }
  }

  // ── Íconos (siempre derechos) y nombres de lugares ──────────────
  const icons: ReactNode[] = landmarkSpots.map((l) => {
    const selected = l.id === o.selectedLandmarkId
    return (
      <g key={`lugar-${l.id}`}>
        {selected && <circle cx={l.s.x} cy={l.s.y} r={iconRadius + 5} fill={MAP_STYLE.highlight} stroke={MAP_STYLE.highlightEdge} strokeWidth={1.5} />}
        <GlyphIcon glyph={glyphFor(l.id, l.category)} x={l.s.x} y={l.s.y} radius={selected ? iconRadius + 1.5 : iconRadius} />
      </g>
    )
  })
  const landmarkLabels: ReactNode[] = []
  if (zoomedIn && o.places) {
    // El lugar seleccionado pone su nombre primero.
    const order = [...landmarkSpots].sort((a, b) => Number(b.id === o.selectedLandmarkId) - Number(a.id === o.selectedLandmarkId))
    for (const l of order) {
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
      const spot = options.find((p) => {
        const box: Box = { cx: p.x, cy: p.y, hw: w / 2 + 1, hh: h / 2 + 1, angle: 0 }
        const fitsScreen = p.x - w / 2 >= 2 && p.x + w / 2 <= width - 2 && p.y - h / 2 >= 2 && p.y + h / 2 <= height - 2
        return fitsScreen && !occupied.collides(box)
      })
      if (!spot) continue
      occupied.add({ cx: spot.x, cy: spot.y, hw: w / 2 + 1, hh: h / 2 + 1, angle: 0 })
      const selected = l.id === o.selectedLandmarkId
      landmarkLabels.push(
        <g key={`lugar-nombre-${l.id}`}>
          <rect
            x={spot.x - w / 2} y={spot.y - h / 2} width={w} height={h} rx={3}
            fill={selected ? MAP_STYLE.highlight : MAP_STYLE.labelBox} stroke="#d8d2c4" strokeWidth={0.8}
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

  // ── Nombres de plazuelas (al acercarse) y referencias de afuera ──
  const areaTexts: ReactNode[] = []
  const placeText = (key: string, text: string, at: Pt, size: number, color: string, italic: boolean) => {
    const lines = splitName(text)
    const w = Math.max(...lines.map((t) => textWidth(t, size, 0))) * 0.92
    const h = lines.length * size * 1.15
    const box: Box = { cx: at.x, cy: at.y, hw: w / 2, hh: h / 2, angle: 0 }
    const fitsScreen = at.x - w / 2 >= 2 && at.x + w / 2 <= width - 2 && at.y - h / 2 >= 2 && at.y + h / 2 <= height - 2
    if (!fitsScreen || occupied.collides(box)) return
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
  if (zoomedIn && o.names) {
    for (const a of model.areaLabels) placeText(`plazuela-${a.id}`, a.name, S(a.at), labelFont, MAP_STYLE.areaText, true)
  }

  return {
    content: (
      <>
        <g>{arrows}</g>
        <g>{areaTexts}</g>
        <g>{icons}</g>
        <g>{landmarkLabels}</g>
        <g>{entryLabels}</g>
        <g>{labels}</g>
      </>
    ),
    nameBoxes,
    edgeChips,
    entryBoxes,
  }
}

/** Nombres de las referencias de afuera (estadio, coliseo, universidad): van con la capa de contexto. */
export function contextLabels(model: CityMapModel, view: MapView): ReactNode {
  const size = Math.max(9, Math.min(13, 7.5 + view.scale * 6) * 0.85)
  return model.contextAreas.map((a) => {
    const at = toScreen(view, centroid(a.points.slice(0, -1)))
    const lines = splitName((a.name ?? '').toUpperCase())
    return (
      <text
        key={a.id} x={at.x} y={at.y - ((lines.length - 1) / 2) * size * 1.15}
        textAnchor="middle" dominantBaseline="central"
        fontFamily={FONT} fontSize={size} fontWeight={700}
        fill={MAP_STYLE.outsideText} stroke={MAP_STYLE.street} strokeWidth={2.5} paintOrder="stroke"
      >
        {lines.map((t, i) => (
          <tspan key={i} x={at.x} dy={i ? size * 1.15 : 0}>{t}</tspan>
        ))}
      </text>
    )
  })
}

/** Medio ancho y medio alto (en pantalla) de una etiqueta del borde. */
function chipHalfSize(chip: { name: string; vertical: boolean }): [number, number] {
  const along = chip.name.length * 3.2 + 16 // texto de 11 px + flecha + márgenes
  const across = 12
  return chip.vertical ? [across, along] : [along, across]
}

/**
 * Etiqueta en el borde para una entrada cuyo nombre no cabe en el mapa:
 * - si su esquina se ve, se sigue la avenida hacia afuera hasta el borde del espacio libre;
 * - si no se ve (fuera de la pantalla o debajo del panel) y el mapa está alejado, se va desde el centro de la
 *   pantalla hacia la esquina, y la etiqueta queda en el borde, en esa dirección.
 * La flecha de la etiqueta apunta hacia donde está (o hacia donde sale) la entrada.
 */
function edgeChipFor(entryId: string, name: string, a: Pt, b: Pt, free: ScreenRect, offscreen: boolean): EdgeChip | null {
  const margin = 4
  const visible = inside(a, free, margin)
  if (!visible && !offscreen) return null
  const center = { x: free.x + free.width / 2, y: free.y + free.height / 2 }
  const [from, to] = visible ? [a, b] : [center, a]
  const len = Math.max(dist(from, to), 1e-6)
  const dir = { x: (to.x - from.x) / len, y: (to.y - from.y) / len }
  // Hasta dónde se puede avanzar en esa dirección sin salir del espacio libre (derecha, izquierda, abajo, arriba).
  const limits = [
    dir.x > 0 ? (free.x + free.width - margin - from.x) / dir.x : Infinity,
    dir.x < 0 ? (free.x + margin - from.x) / dir.x : Infinity,
    dir.y > 0 ? (free.y + free.height - margin - from.y) / dir.y : Infinity,
    dir.y < 0 ? (free.y + margin - from.y) / dir.y : Infinity,
  ]
  const reach = Math.min(...limits)
  const vertical = limits.indexOf(reach) < 2 // queda en un costado
  // Si la avenida entera se ve (pero su nombre no cupo), la etiqueta va en su punta.
  const s = visible ? Math.min(reach, len) : reach
  const [hw, hh] = chipHalfSize({ name, vertical })
  return {
    entryId,
    name,
    vertical,
    // Pegada al borde, metida hacia adentro solo lo justo para que quepa entera.
    x: clamp(from.x + dir.x * s, free.x + margin + hw, free.x + free.width - margin - hw),
    y: clamp(from.y + dir.y * s, free.y + margin + hh, free.y + free.height - margin - hh),
    angleDeg: (Math.atan2(dir.y, dir.x) * 180) / Math.PI,
  }
}

/**
 * Busca un lugar libre para la etiqueta del borde deslizándola A LO LARGO del borde
 * (0, +1, −1, +2, −2… pasos); si esa fila se llena, usa otra fila más adentro (hasta 4).
 * Prueba primero sin tapar nada; si no hay, sin tapar textos; y al final solo sin tapar
 * botones, panel ni otras etiquetas. Si su borde está lleno, prueba los otros bordes
 * (la flecha sigue apuntando hacia la entrada). Devuelve null solo en pantallas diminutas.
 */
function placeEdgeChip(chip: EdgeChip, free: ScreenRect, levels: Occupancy[], blocked: (box: Box) => boolean): EdgeChip | null {
  const margin = 4
  const center = { x: free.x + free.width / 2, y: free.y + free.height / 2 }
  // Los 4 bordes: primero el suyo, después los demás, del más cercano al más lejano.
  const edges = [
    { vertical: true, side: -1 }, { vertical: true, side: 1 },
    { vertical: false, side: -1 }, { vertical: false, side: 1 },
  ]
  const ownSide = chip.vertical ? Math.sign(chip.x - center.x) : Math.sign(chip.y - center.y)
  const edgeDistance = (e: { vertical: boolean; side: number }) => {
    if (e.vertical === chip.vertical && e.side === ownSide) return -1
    if (e.vertical) return Math.abs((e.side > 0 ? free.x + free.width : free.x) - chip.x)
    return Math.abs((e.side > 0 ? free.y + free.height : free.y) - chip.y)
  }
  edges.sort((p, q) => edgeDistance(p) - edgeDistance(q))

  // Primero su propio borde (con todos los niveles); solo si ahí no hay sitio, los otros bordes.
  for (const group of [edges.slice(0, 1), edges.slice(1)]) for (let level = levels.length; level >= 1; level--) {
    for (const edge of group) {
      const own = edge.vertical === chip.vertical && edge.side === ownSide
      const [hw, hh] = chipHalfSize({ name: chip.name, vertical: edge.vertical })
      const step = (edge.vertical ? hh : hw) * 0.5 + 4
      const [lo, hi] = edge.vertical
        ? [free.y + margin + hh, free.y + free.height - margin - hh]
        : [free.x + margin + hw, free.x + free.width - margin - hw]
      // Fila pegada al borde y el paso hacia adentro.
      const first = edge.vertical
        ? (edge.side > 0 ? free.x + free.width - margin - hw : free.x + margin + hw)
        : (edge.side > 0 ? free.y + free.height - margin - hh : free.y + margin + hh)
      const inward = -edge.side * (edge.vertical ? 2 * hw + 8 : 2 * hh + 8)
      const start = clamp(edge.vertical ? chip.y : chip.x, lo, hi)
      const tries = Math.ceil((hi - lo) / step) + 1
      for (let row = 0; row < 4; row++) {
        for (let k = 0; k <= tries; k++) {
          for (const sign of k ? [1, -1] : [1]) {
            const pos = start + sign * k * step
            if (pos < lo - 0.5 || pos > hi + 0.5) continue
            const across = (own && row === 0 ? (edge.vertical ? chip.x : chip.y) : first) + row * inward
            const moved = edge.vertical
              ? { ...chip, vertical: true, x: across, y: pos }
              : { ...chip, vertical: false, x: pos, y: across }
            const box: Box = { cx: moved.x, cy: moved.y, hw: hw + 2, hh: hh + 2, angle: 0 }
            if (!blocked(box) && levels.slice(0, level).every((occ) => !occ.collides(box))) return moved
          }
        }
      }
    }
  }
  return null
}

/** Puntos de control de un rectángulo (girado): centro, esquinas y medios de los lados. */
function boxPoints(box: Box): Pt[] {
  const [c, sn] = [Math.cos(box.angle), Math.sin(box.angle)]
  const out: Pt[] = []
  for (const fx of [-1, 0, 1]) {
    for (const fy of [-1, 0, 1]) {
      const [dx, dy] = [fx * box.hw, fy * box.hh]
      out.push({ x: box.cx + dx * c - dy * sn, y: box.cy + dx * sn + dy * c })
    }
  }
  return out
}

/** Distancia de un punto a un segmento (en las mismas unidades). */
function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len2 = dx * dx + dy * dy
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2))
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}
