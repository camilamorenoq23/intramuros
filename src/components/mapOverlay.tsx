import type { ReactNode } from 'react'
import type { Street } from '../data/types.ts'
import type { CityMapModel, LabelCandidate, Pt } from '../logic/cityMap.ts'
import { ALL_PLACES_SCALE, dist, landmarkVisible, pointInPolygon, WIDTHS } from '../logic/cityMap.ts'
import { readableAngle, toScreen, type MapView } from '../logic/mapView.ts'
import { glyphFor } from './glyphs.ts'
import { GlyphIcon } from './mapIcons.tsx'
import type { PortalType } from '../logic/portalType.ts'
import { accessMarkRadius, markBox, nameRule, portalSignAt, portalSignRadius, placePortal, portalsOf, portalMarkRadius, visibleAccesses, type PortalSpot } from '../logic/portals.ts'
import { boxesOverlap, boxPoints, rectToBox, type Box, type ScreenRect } from '../logic/screenBox.ts'
import { MAP_FONT as FONT, MAP_STYLE } from './mapStyle.ts'

// Capa de arriba del mapa: nombres de calles, flechas, íconos y nombres de lugares.
// Se calcula en PÍXELES para la cámara "asentada" (cuando el dedo se suelta),
// porque los textos deben quedar derechos y sin encimarse.
// Devuelve el dibujo y, además, dónde quedó cada nombre (para tocarlo en el modo
// fantasma) y qué entradas no cupieron (para mostrarlas en el borde).

export type { Box, ScreenRect }
export { boxesOverlap }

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
  /** Si viene, estas portadas se resaltan y las demás se atenúan (mapas de las preguntas). */
  portalFocus?: ReadonlySet<string>
  /** Portadas o accesos que llevan nombre sí o sí (el elegido, la portada de la perspectiva). */
  portalPinned?: ReadonlySet<string>
  /** ¿Se dibujan los accesos a la Av. España? (Sí en Explorar y Aprende; no en las preguntas.) */
  accesses?: boolean
  /** ¿Se ven los puntos de referencia? (Sus marcas de baluarte ocupan su lugar antes que los nombres.) */
  references?: boolean
}

/** Letrero en el borde para una portada que quedó fuera de la pantalla. */
export interface EdgeChip {
  entryId: string
  name: string
  x: number
  y: number
  /** Hacia dónde está la portada de verdad, visto desde el centro del espacio libre (grados de pantalla). */
  angleDeg: number
  /** En los bordes de los costados va vertical (de abajo hacia arriba), para no tapar el mapa. */
  vertical: boolean
}

export interface OverlayLayout {
  content: ReactNode
  /** Dónde quedó cada nombre de calle (sirve para tocar los espacios en blanco). */
  nameBoxes: { streetId: string; box: Box }[]
  edgeChips: EdgeChip[]
  /** Dónde quedó el nombre de cada portada y de cada acceso (para las pruebas). */
  entryBoxes: { entryId: string; box: Box; kind: 'portal' | 'access' }[]
  /** Dónde quedó la marca de cada portada y de cada acceso que se ve (para las pruebas). */
  portalMarks: { entryId: string; at: Pt; r: number; kind: 'portal' | 'access' }[]
  /** Lo que los nombres de afuera (estadio, coliseo…) no pueden tapar: portadas, letreros y botones. */
  keepClear: readonly Box[]
  /** Todo lo ya ocupado (nombres, íconos, flechas…): los puntos de referencia de adentro lo esquivan. */
  occupiedBoxes: readonly Box[]
}

// ── Espacios ocupados (para que nada se encime) ───────────────────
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
  list(): readonly Box[] {
    return this.boxes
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
        .filter((l) => !l.path && landmarkVisible(l, view.scale, o.selectedLandmarkId))
        .map((l) => ({ ...l, s: S(l.at) }))
        .filter((l) => inView(l.s, -iconRadius))
    : []
  for (const l of landmarkSpots) occupied.add({ cx: l.s.x, cy: l.s.y, hw: iconRadius + 1, hh: iconRadius + 1, angle: 0 })

  // ── Restos de la muralla: marca de baluarte (antes que los nombres, para que no la tapen) ──
  const bastionR = bastionRadius(view)
  const bastions: ReactNode[] = []
  const hardBastions: Box[] = []
  if (o.references) {
    for (const r of model.references) {
      if (r.kind === 'building') continue
      const at = S(r.at)
      if (!inView(at, -bastionR)) continue
      const box: Box = { cx: at.x, cy: at.y, hw: bastionR + 1, hh: bastionR + 1, angle: 0 }
      occupied.add(box)
      hardBastions.push(box)
      bastions.push(<BastionMark key={`baluarte-${r.id}`} at={at} r={bastionR} />)
    }
  }

  // ── Paseo peatonal: no lleva ícono; su nombre va sobre los adoquines ──
  // (No se escribe si los nombres de calles están escondidos: diría la calle.)
  const walkTexts: ReactNode[] = []
  if (o.places && o.names && !o.ghost && !o.onlyNames) {
    for (const l of model.landmarks.filter((x) => x.path)) {
      const pts = l.path!.map(S)
      const size = clamp(streetFont * 0.85, 8.5, 12.5)
      const len = textWidth(l.name, size, 0) * 0.9
      const total = lengthOf(pts)
      if (total < len + 16) continue
      const mid = pointAt(pts, total / 2).p
      if (!inView(mid, len / 2)) continue
      const [a, b] = [pointAt(pts, total / 2 - len / 2).p, pointAt(pts, total / 2 + len / 2).p]
      const angleDeg = readableAngle(b.x - a.x, b.y - a.y)
      const box: Box = { cx: mid.x, cy: mid.y, hw: len / 2 + 3, hh: size * 0.62, angle: (angleDeg * Math.PI) / 180 }
      if (occupied.collides(box)) continue
      occupied.add(box)
      textsOnly.add(box)
      const selected = l.id === o.selectedLandmarkId
      walkTexts.push(
        <text
          key={`paseo-${l.id}`} x={mid.x} y={mid.y}
          transform={`rotate(${angleDeg.toFixed(2)} ${mid.x.toFixed(1)} ${mid.y.toFixed(1)})`}
          textAnchor="middle" dominantBaseline="central"
          fontFamily={FONT} fontSize={size} fontWeight={700} fontStyle="italic"
          fill={MAP_STYLE.walkText} stroke={selected ? MAP_STYLE.highlight : MAP_STYLE.pedestrian} strokeWidth={3} paintOrder="stroke"
        >
          {l.name}
        </text>,
      )
    }
  }

  // ── Portadas: entradas, salidas y una doble (marca sobre la Av. España + nombre afuera) ──
  const portalNodes: ReactNode[] = []
  const edgeChips: EdgeChip[] = []
  const entryBoxes: OverlayLayout['entryBoxes'] = []
  const portalMarks: OverlayLayout['portalMarks'] = []
  // Lo que un nombre de portada o un letrero del borde NUNCA puede tapar: botones, panel, marcas y otros nombres.
  const hard = new Occupancy()
  for (const r of o.reserved) hard.add(rectToBox(r))
  for (const b of hardBastions) hard.add(b)
  // Ningún nombre puede quedar encima del óvalo (taparía calles de adentro).
  const oval = model.ovalExtent.map(S)
  const onOval = (box: Box) => boxPoints(box).some((p) => pointInPolygon(p, oval))
  const fitsFree = (box: Box) => boxPoints(box).every((p) => inside(p, o.free, 2) && inView(p, 2))
  const markR = portalMarkRadius(model, view, o.accesses !== false)
  const marks = portalsOf(model).map((p) => ({ p, at: S(p.at) }))
  // Señal de entrada / salida / doble: un círculo chico junto a la marca, sobre la avenida
  // (del lado de afuera), con una flecha que entra al óvalo, sale de él, o las dos.
  // (Pegada a la marca, la monta un poco, para ocupar poco lugar: ver portals.ts.)
  const signR = portalSignRadius(markR)
  const signs = marks.map((m) => {
    const ahead = S({ x: m.p.at.x + m.p.dir.x * 10, y: m.p.at.y + m.p.dir.y * 10 })
    const len = Math.hypot(ahead.x - m.at.x, ahead.y - m.at.y) || 1
    const d = { x: (ahead.x - m.at.x) / len, y: (ahead.y - m.at.y) / len }
    return { at: portalSignAt(m.at, d, markR), d }
  })
  const allMarkBoxes = marks.flatMap((m, i) => [markBox({ mark: m.at, markR }), markBox({ mark: signs[i].at, markR: signR })])
  const shown = marks.map((m) => inside(m.at, o.free, 2) && inView(m.at, 2))
  const focus = o.portalFocus
  marks.forEach((m, i) => {
    if (!shown[i]) return
    for (const occ of [occupied, textsOnly, hard]) {
      occ.add(allMarkBoxes[2 * i])
      occ.add(allMarkBoxes[2 * i + 1])
    }
    portalMarks.push({ entryId: m.p.id, at: m.at, r: markR, kind: 'portal' })
  })
  // Las marcas de los accesos también se reservan desde ya (ningún nombre de portada las tapa).
  const accessR = accessMarkRadius(model, view)
  const accessMarks = o.accesses === false ? [] : visibleAccesses(model, view).map((p) => ({ p, at: S(p.at) }))
  const accessBoxes = accessMarks.map((m) => markBox({ mark: m.at, markR: accessR }))
  const accessShown = accessMarks.map((m) => inside(m.at, o.free, 2) && inView(m.at, 2))
  accessMarks.forEach((m, i) => {
    if (!accessShown[i]) return
    for (const occ of [occupied, textsOnly, hard]) occ.add(accessBoxes[i])
    portalMarks.push({ entryId: m.p.id, at: m.at, r: accessR, kind: 'access' })
  })
  const needChip: { id: string; name: string; at: Pt }[] = []
  // Con un foco (lecciones y preguntas), solo las portadas y accesos del foco llevan nombre;
  // las demás se ven atenuadas y sin nombre (Fase 4, Ajustes). Sin foco, las principales llevan
  // nombre siempre; las secundarias y los accesos, al acercar (pulido final; ver nameRule).
  const named = nameRule(model, view, focus, o.portalPinned)
  const namePortal = (m: (typeof marks)[number], i: number) => {
    if (!named(m.p)) return
    if (!shown[i]) {
      // Fuera de la pantalla: con el mapa alejado, un letrero en el borde, en su dirección real.
      // (Acercado no se ponen, para no llenar de letreros la calle que estás mirando.)
      if (view.scale < ALL_PLACES_SCALE) needChip.push({ id: m.p.id, name: m.p.name, at: m.at })
      return
    }
    // El nombre va pegado a su marca, en la línea de la avenida; si no cabe, prueba el nombre corto.
    const avoid = [...hard.list(), ...allMarkBoxes, ...accessBoxes]
    const shortName = m.p.name.replace(/^(Av\.|Jr\.|Calle)\s*/, '')
    let spot: PortalSpot | null = null
    for (const name of shortName !== m.p.name ? [m.p.name, shortName] : [m.p.name]) {
      const s = placePortal(model, view, m.p, name, oval, avoid, o.accesses !== false)
      if (!s.crowded && fitsFree(s.label)) {
        spot = s
        break
      }
    }
    // Se ve la marca, pero su nombre no cabe junto a ella: se oculta (no se aleja). Aparece al acercar.
    if (!spot) return
    for (const occ of [occupied, textsOnly, hard]) occ.add(spot.label)
    entryBoxes.push({ entryId: spot.id, box: spot.label, kind: 'portal' })
    const dim = focus && !focus.has(spot.id)
    const strong = focus?.has(spot.id)
    const { cx, cy } = spot.label
    const { font, lines } = spot
    portalNodes.push(
      <text
        key={`entrada-nombre-${spot.id}`} x={cx} y={cy - ((lines.length - 1) / 2) * font * 1.2}
        textAnchor="middle" dominantBaseline="central"
        fontFamily={FONT} fontSize={font} fontWeight={strong ? 800 : 700}
        fill={strong ? MAP_STYLE.text : MAP_STYLE.entryText} stroke={MAP_STYLE.background} strokeWidth={3.5} paintOrder="stroke"
        opacity={dim ? 0.5 : 1}
      >
        {lines.map((t, k) => (
          <tspan key={k} x={cx} dy={k ? font * 1.2 : 0}>{t}</tspan>
        ))}
      </text>,
    )
  }
  // ── Accesos a la Av. España: marca chica y nombre más chico; ceden el lugar a las portadas ──
  // (Si su nombre no cabe, no se escribe: los accesos no llevan letreros en el borde.)
  // Con el óvalo completo, los accesos van sin nombre (aparece al acercar).
  const nameAccess = (m: (typeof accessMarks)[number], i: number) => {
    if (!accessShown[i] || !named(m.p)) return
    const avoid = [...hard.list(), ...allMarkBoxes, ...accessBoxes]
    const shortName = m.p.name.replace(/^(Av\.|Jr\.|Calle)\s*/, '')
    let spot: PortalSpot | null = null
    for (const name of [m.p.name, shortName]) {
      const s = placePortal(model, view, m.p, name, oval, avoid)
      if (!s.crowded && fitsFree(s.label)) {
        spot = s
        break
      }
    }
    if (!spot) return
    for (const occ of [occupied, textsOnly, hard]) occ.add(spot.label)
    entryBoxes.push({ entryId: spot.id, box: spot.label, kind: 'access' })
    const strong = focus?.has(spot.id)
    const { cx, cy } = spot.label
    const { font, lines } = spot
    portalNodes.push(
      <text
        key={`entrada-nombre-${spot.id}`} x={cx} y={cy - ((lines.length - 1) / 2) * font * 1.15}
        textAnchor="middle" dominantBaseline="central"
        fontFamily={FONT} fontSize={font} fontWeight={strong ? 800 : 600}
        fill={strong ? MAP_STYLE.text : MAP_STYLE.accessText} stroke={MAP_STYLE.background} strokeWidth={3} paintOrder="stroke"
        opacity={focus && !strong ? 0.5 : 1}
      >
        {lines.map((t, k) => (
          <tspan key={k} x={cx} dy={k ? font * 1.15 : 0}>{t}</tspan>
        ))}
      </text>,
    )
  }
  // La portada fijada (la elegida o la de la perspectiva) se nombra primero; después las
  // portadas y al final los accesos, que se acomodan alrededor.
  const pinnedFirst = (id: string) => (o.portalPinned?.has(id) ? 0 : 1)
  ;[
    ...marks.map((m, i) => ({ id: m.p.id, run: () => namePortal(m, i) })),
    ...accessMarks.map((m, i) => ({ id: m.p.id, run: () => nameAccess(m, i) })),
  ]
    .sort((a, b) => pinnedFirst(a.id) - pinnedFirst(b.id))
    .forEach((x) => x.run())
  marks.forEach((m, i) => {
    if (!shown[i]) return
    const dim = focus && !focus.has(m.p.id)
    portalNodes.push(
      <PortalMark key={`portada-${m.p.id}`} at={m.at} r={markR} strong={focus?.has(m.p.id)} dim={dim} />,
    )
    if (m.p.type) portalNodes.push(<PortalSign key={`senal-${m.p.id}`} at={signs[i].at} out={signs[i].d} r={signR} type={m.p.type} dim={dim} />)
  })
  accessMarks.forEach((m, i) => {
    if (!accessShown[i]) return
    portalNodes.push(<AccessMark key={`acceso-${m.p.id}`} at={m.at} r={accessR} strong={focus?.has(m.p.id)} dim={focus && !focus.has(m.p.id)} />)
  })
  for (const c of needChip) {
    const shortName = c.name.replace(/^(Av|Jr)\.\s*/, '')
    const levels = [hard, textsOnly, occupied]
    const chip =
      edgeChipToward(c.id, c.name, c.at, o.free, levels, onOval) ??
      (shortName !== c.name ? edgeChipToward(c.id, shortName, c.at, o.free, levels, onOval) : null)
    if (!chip) continue
    const [hw, hh] = chipHalfSize(chip)
    const chipBox: Box = { cx: chip.x, cy: chip.y, hw: hw + 2, hh: hh + 2, angle: 0 }
    for (const occ of levels) occ.add(chipBox)
    edgeChips.push(chip)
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
      // Prefijo propio: una calzada ("gamarra-2") puede llamarse igual que una cuadra ("gamarra-2").
      if (separated) own.forEach((c) => tryArrow(`flecha-calzada-${c.id}`, c.points.map(S), [0.5, 0.4, 0.6]))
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
        for (let s = step / 2, i = 0; s < len; s += step, i++) tryArrow(`flecha-calzada-${c.id}-${i}`, pts, [s / len], false, false)
      }
    }
  }

  // ── Íconos (siempre derechos) y nombres de lugares ──────────────
  const icons: ReactNode[] = landmarkSpots.map((l) => {
    const selected = l.id === o.selectedLandmarkId
    return (
      <g key={`lugar-${l.id}`} data-lugar={l.id}>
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
        <g>{walkTexts}</g>
        <g>{bastions}</g>
        <g>{icons}</g>
        <g>{landmarkLabels}</g>
        <g>{labels}</g>
        <g>{portalNodes}</g>
      </>
    ),
    nameBoxes,
    edgeChips,
    entryBoxes,
    portalMarks,
    keepClear: hard.list(),
    occupiedBoxes: occupied.list(),
  }
}

/**
 * Capa "Puntos de referencia" (Fase 4, Paso 3). No entran a las preguntas: solo ayudan a orientarse.
 * - Los de afuera del óvalo (estadio, coliseo, UNT, APIAT, Zona Franca): su nombre, siempre.
 * - Los de adentro (centros comerciales, bomberos...): su nombre, al acercarse.
 * - Los restos de la muralla (tramo, portada, baluarte): una marca de baluarte, distinta del
 *   arco de las portadas; su nombre, al acercarse.
 * Las marcas de baluarte las pone layoutOverlay (antes que los nombres de calles); aquí van los nombres.
 * Ceden su lugar: no tapan portadas, letreros ni botones (`hard`), y los de adentro tampoco
 * nombres de calles, íconos ni flechas (`taken`). Si no caben, no se escriben.
 */
export function referenceLabels(
  model: CityMapModel, view: MapView, hard: readonly Box[] = [], zoomedIn = false, taken: readonly Box[] = [],
): ReactNode {
  const size = Math.max(9, Math.min(13, 7.5 + view.scale * 6) * 0.85)
  const innerSize = clamp(6 + view.scale * 3, 9, 11)
  const r = bastionRadius(view)
  const placed: Box[] = []
  const free = (box: Box, strict: boolean) =>
    !hard.some((b) => boxesOverlap(b, box)) && !placed.some((b) => boxesOverlap(b, box)) && (!strict || !taken.some((b) => boxesOverlap(b, box)))
  const onScreen = (p: Pt, m: number) => p.x >= -m && p.y >= -m && p.x <= view.width + m && p.y <= view.height + m
  const texts: ReactNode[] = []
  const write = (key: string, text: string, at: Pt, fontSize: number, color: string, strict: boolean, upper: boolean): boolean => {
    const lines = splitName(upper ? text.toUpperCase() : text)
    const longest = lines.reduce((m, l) => (l.length > m.length ? l : m), '')
    const box: Box = { cx: at.x, cy: at.y, angle: 0, hw: (textWidth(longest, fontSize, 0) * (upper ? 1 : 0.9)) / 2, hh: (lines.length * fontSize * 1.15) / 2 }
    if (!free(box, strict) || !onScreen(at, -box.hw)) return false
    placed.push(box)
    texts.push(
      <text
        key={key} x={at.x} y={at.y - ((lines.length - 1) / 2) * fontSize * 1.15}
        textAnchor="middle" dominantBaseline="central"
        fontFamily={FONT} fontSize={fontSize} fontWeight={700}
        fill={color} stroke={MAP_STYLE.street} strokeWidth={2.5} paintOrder="stroke"
      >
        {lines.map((t, i) => (
          <tspan key={i} x={at.x} dy={i ? fontSize * 1.15 : 0}>{t}</tspan>
        ))}
      </text>,
    )
    return true
  }
  for (const ref of model.references) {
    const at = toScreen(view, ref.at)
    if (!onScreen(at, 60)) continue
    if (ref.kind !== 'building') {
      // Su marca ya está en el mapa (layoutOverlay); aquí solo va el nombre, al acercarse.
      if (!zoomedIn) continue
      // Nombre junto a la marca: a un costado, abajo o arriba (donde quepa).
      const lines = splitName(ref.name)
      const w = Math.max(...lines.map((t) => textWidth(t, innerSize, 0))) * 0.9
      const h = lines.length * innerSize * 1.15
      const gap = r + 4
      const options = [
        { x: at.x + gap + w / 2, y: at.y }, { x: at.x - gap - w / 2, y: at.y },
        { x: at.x, y: at.y + gap + h / 2 }, { x: at.x, y: at.y - gap - h / 2 },
      ]
      options.some((p) => write(`referencia-${ref.id}`, ref.name, p, innerSize, MAP_STYLE.referenceText, true, false))
      continue
    }
    if (ref.inside) {
      if (zoomedIn) write(`referencia-${ref.id}`, ref.name, at, innerSize, MAP_STYLE.referenceText, true, false)
    } else {
      write(`referencia-${ref.id}`, ref.name, at, size, MAP_STYLE.outsideText, false, true)
    }
  }
  return <>{texts}</>
}

/** Tamaño de la marca de baluarte (medio lado, en píxeles). */
const bastionRadius = (view: MapView) => clamp(view.scale * 8, 5.5, 8.5)

/** Medio ancho y medio alto (en pantalla) de una etiqueta del borde. */
function chipHalfSize(chip: { name: string; vertical: boolean }): [number, number] {
  const along = chip.name.length * 3.2 + 16 // texto de 11 px + flecha + márgenes
  const across = 12
  return chip.vertical ? [across, along] : [along, across]
}

/**
 * Letrero en el borde para una portada que no se ve: va en la dirección REAL en la que
 * está (desde el centro del espacio libre hacia la portada), donde esa línea toca el borde.
 * Si ahí choca con algo, se desliza a lo largo de ESE borde (o del borde vecino hacia el
 * mismo lado, si está en una esquina); nunca salta al lado contrario.
 * Prueba primero sin tapar nada; si no hay sitio, sin tapar textos; y al final solo sin
 * tapar botones, panel, marcas ni otros letreros.
 */
function edgeChipToward(
  entryId: string, name: string, target: Pt, free: ScreenRect, levels: Occupancy[], blocked: (box: Box) => boolean,
): EdgeChip | null {
  const margin = 4
  const c = { x: free.x + free.width / 2, y: free.y + free.height / 2 }
  const len = dist(c, target) || 1
  const dir = { x: (target.x - c.x) / len, y: (target.y - c.y) / len }
  const angleDeg = (Math.atan2(dir.y, dir.x) * 180) / Math.PI
  // Los bordes que la línea toca, del primero al segundo (el suyo y el vecino en esa dirección).
  const hits = [
    { vertical: true, side: 1, t: dir.x > 1e-6 ? (free.x + free.width - c.x) / dir.x : Infinity },
    { vertical: true, side: -1, t: dir.x < -1e-6 ? (free.x - c.x) / dir.x : Infinity },
    { vertical: false, side: 1, t: dir.y > 1e-6 ? (free.y + free.height - c.y) / dir.y : Infinity },
    { vertical: false, side: -1, t: dir.y < -1e-6 ? (free.y - c.y) / dir.y : Infinity },
  ]
    .filter((h) => Number.isFinite(h.t))
    .sort((p, q) => p.t - q.t)
  for (const edge of hits) {
    const [hw, hh] = chipHalfSize({ name, vertical: edge.vertical })
    const [lo, hi] = edge.vertical
      ? [free.y + margin + hh, free.y + free.height - margin - hh]
      : [free.x + margin + hw, free.x + free.width - margin - hw]
    const first = edge.vertical
      ? (edge.side > 0 ? free.x + free.width - margin - hw : free.x + margin + hw)
      : (edge.side > 0 ? free.y + free.height - margin - hh : free.y + margin + hh)
    const inward = -edge.side * (edge.vertical ? 2 * hw + 8 : 2 * hh + 8)
    const hit = { x: c.x + dir.x * edge.t, y: c.y + dir.y * edge.t }
    const start = clamp(edge.vertical ? hit.y : hit.x, lo, hi)
    const step = (edge.vertical ? hh : hw) * 0.5 + 4
    const tries = Math.ceil((hi - lo) / step) + 1
    for (let level = levels.length; level >= 1; level--) {
      for (let row = 0; row < 3; row++) {
        for (let k = 0; k <= tries; k++) {
          for (const sign of k ? [1, -1] : [1]) {
            const pos = start + sign * k * step
            if (pos < lo - 0.5 || pos > hi + 0.5) continue
            const across = first + row * inward
            const chip: EdgeChip = edge.vertical
              ? { entryId, name, angleDeg, vertical: true, x: across, y: pos }
              : { entryId, name, angleDeg, vertical: false, x: pos, y: across }
            const box: Box = { cx: chip.x, cy: chip.y, hw: hw + 2, hh: hh + 2, angle: 0 }
            // Deslizarlo no puede alejarlo de su dirección real (más de 50°).
            if (angleOff(chip.x - c.x, chip.y - c.y, dir) > 50) continue
            if (!blocked(box) && levels.slice(0, level).every((occ) => !occ.collides(box))) return chip
          }
        }
      }
    }
  }
  return null
}

/** Ángulo (grados) entre el vector (x, y) y la dirección `dir` (de largo 1). */
function angleOff(x: number, y: number, dir: Pt): number {
  return (Math.abs(Math.atan2(x * dir.y - y * dir.x, x * dir.x + y * dir.y)) * 180) / Math.PI
}

/** Arco de la portada (una puerta de la muralla), dentro de un cuadrado de medio lado r. */
export function portalArchPath(r: number): string {
  const [w, base, spring] = [r * 0.46, r * 0.58, r * 0.02]
  return `M${-w} ${base} V${spring} A${w} ${w} 0 0 1 ${w} ${spring} V${base} M${-r * 0.7} ${base} H${r * 0.7}`
}

/**
 * Marca de un acceso a la Av. España: más chica que la portada y sin arco (no es una
 * puerta del óvalo): un círculo del color de la muralla con un punto ocre.
 */
function AccessMark({ at, r, strong, dim }: { at: Pt; r: number; strong?: boolean; dim?: boolean }) {
  return (
    <g transform={`translate(${at.x.toFixed(1)} ${at.y.toFixed(1)})`} opacity={dim ? 0.45 : 1}>
      {strong && <circle r={r * 1.6} fill={MAP_STYLE.highlight} stroke={MAP_STYLE.highlightEdge} strokeWidth={1.5} />}
      <circle r={r} fill={MAP_STYLE.portal} stroke="#ffffff" strokeWidth={1.3} />
      <circle r={r * 0.38} fill={MAP_STYLE.portalArch} />
    </g>
  )
}

/**
 * Marca de un resto de la muralla (tramo, portada antigua o baluarte): un baluarte visto
 * desde arriba (pentágono con punta), del color de la muralla. No es el arco de las portadas.
 */
function BastionMark({ at, r }: { at: Pt; r: number }) {
  const p = [[0, -r * 1.1], [r, -r * 0.25], [r * 0.75, r], [-r * 0.75, r], [-r, -r * 0.25]]
  return (
    <g transform={`translate(${at.x.toFixed(1)} ${at.y.toFixed(1)})`}>
      <path d={`M${p.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`} fill={MAP_STYLE.wallRemain} stroke="#ffffff" strokeWidth={1.3} strokeLinejoin="round" />
      <path d={`M${(-r * 0.45).toFixed(1)} ${(r * 0.35).toFixed(1)}H${(r * 0.45).toFixed(1)}`} stroke={MAP_STYLE.portalArch} strokeWidth={Math.max(1.2, r * 0.18)} strokeLinecap="round" />
    </g>
  )
}

/**
 * Señal de una portada: ENTRADA (verde, la flecha apunta hacia el óvalo), SALIDA (almagre,
 * la flecha apunta hacia afuera) o DOBLE (color de la muralla, flecha de dos puntas).
 * `out` es la dirección de la avenida hacia afuera, en la pantalla.
 */
export function PortalSign({ at, out, r, type, dim }: { at: Pt; out: Pt; r: number; type: PortalType; dim?: boolean }) {
  const fill = type === 'entrada' ? MAP_STYLE.portalIn : type === 'salida' ? MAP_STYLE.portalOut : MAP_STYLE.portal
  // La flecha se dibuja apuntando a la derecha y se gira: entrada → hacia adentro; salida → hacia afuera.
  const toward = type === 'entrada' ? { x: -out.x, y: -out.y } : out
  const angle = (Math.atan2(toward.y, toward.x) * 180) / Math.PI
  const [a, h] = [r * 0.58, r * 0.42]
  const w = Math.max(1.3, r * 0.22)
  const head = (x: number, dir: 1 | -1) => `M${x - dir * h} ${-h} L${x} 0 L${x - dir * h} ${h}`
  const label = { entrada: 'Entrada', salida: 'Salida', doble: 'Doble sentido', peatonal: 'Peatonal' }[type]
  return (
    <g transform={`translate(${at.x.toFixed(1)} ${at.y.toFixed(1)})`} opacity={dim ? 0.45 : 1} aria-label={label}>
      <circle r={r} fill={fill} stroke="#ffffff" strokeWidth={1.3} />
      <g transform={`rotate(${angle.toFixed(1)})`} stroke="#ffffff" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" fill="none">
        {type === 'peatonal' ? (
          <circle r={r * 0.25} fill="#ffffff" stroke="none" />
        ) : (
          <>
            <path d={`M${-a} 0 H${a}`} />
            <path d={head(a, 1)} />
            {type === 'doble' && <path d={head(-a, -1)} />}
          </>
        )}
      </g>
    </g>
  )
}

/** Marca de una portada sobre la Av. España. */
function PortalMark({ at, r, strong, dim }: { at: Pt; r: number; strong?: boolean; dim?: boolean }) {
  return (
    <g transform={`translate(${at.x.toFixed(1)} ${at.y.toFixed(1)})`} opacity={dim ? 0.45 : 1}>
      {strong && <circle r={r * 1.45} fill={MAP_STYLE.highlight} stroke={MAP_STYLE.highlightEdge} strokeWidth={1.5} />}
      <rect x={-r} y={-r} width={2 * r} height={2 * r} rx={r * 0.3} fill={MAP_STYLE.portal} stroke="#ffffff" strokeWidth={1.5} />
      <path d={portalArchPath(r)} fill="none" stroke={MAP_STYLE.portalArch} strokeWidth={Math.max(1.4, r * 0.17)} strokeLinecap="round" strokeLinejoin="round" />
    </g>
  )
}

/** Distancia de un punto a un segmento (en las mismas unidades). */
function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len2 = dx * dx + dy * dy
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2))
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}
