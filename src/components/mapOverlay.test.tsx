import { describe, expect, it } from 'vitest'
import { isValidElement, type ReactElement, type ReactNode } from 'react'
import * as data from '../data/index.ts'
import { ALL_PLACES_SCALE, buildCityMap, pointInPolygon, type Pt } from '../logic/cityMap.ts'
import { freeFor, overviewView, reservedFor, sheetSnaps, type ExploreChrome } from '../logic/exploreLayout.ts'
import { toScreen, type MapView } from '../logic/mapView.ts'
import { perspectiveRotation, type PerspectiveId } from '../logic/perspective.ts'
import { accessesOf, minorNamesVisible, NEAR_STEPS, portalSignAt, portalSignOffset, portalSignRadius, portalsOf } from '../logic/portals.ts'
import { quizMapView, quizReserved } from '../logic/quizMap.ts'
import { boxesOverlap, rectToBox, type Box, type ScreenRect } from '../logic/screenBox.ts'
import { layoutOverlay } from './mapOverlay.tsx'

// Pruebas de las portadas (entradas, salidas y una doble) y de los accesos a la Av. España:
// para todas las perspectivas (Norte arriba, cada portada, cada acceso y un giro libre), en el
// celular y en la compu, cada marca, señal, nombre o letrero queda del lado correcto, ninguno
// se encima con otro, ninguno cae dentro del óvalo y ninguno tapa botones. Se usan las mismas
// cuentas que las pantallas (src/logic/exploreLayout.ts y src/logic/quizMap.ts).
// En los mapas de las preguntas no se dibujan los accesos, y solo llevan nombre las portadas
// que importan (la de la perspectiva); las demás van atenuadas, sin nombre.

const model = buildCityMap({ ...data, areas: data.mapAreas })
const FREE_ROTATION = 200 // un giro libre cualquiera
const PERSPECTIVES: PerspectiveId[] = [
  'north',
  ...data.entries.map((e) => `entry:${e.id}` as PerspectiveId),
  ...data.accesses.map((a) => `entry:${a.id}` as PerspectiveId),
  'free',
]
const rotationOf = (p: PerspectiveId) => perspectiveRotation(p, model, FREE_ROTATION)
const PORTALS = data.entries.map((e) => e.id).sort()
/** Las portadas principales: llevan nombre siempre (Fase 4, pulido final). */
const MAJOR = data.entries.filter((e) => e.rank === 'major').map((e) => e.id).sort()

/** Lo que dibuja la capa, aplanado (para buscar los nombres de las entradas). */
function elements(node: ReactNode, out: ReactElement[] = []): ReactElement[] {
  if (Array.isArray(node)) node.forEach((n) => elements(n, out))
  else if (isValidElement(node)) {
    out.push(node)
    elements((node.props as { children?: ReactNode }).children, out)
  }
  return out
}

/** Rectángulo de un letrero del borde (igual que en mapOverlay). */
const chipBox = (c: { name: string; vertical: boolean; x: number; y: number }): Box => {
  const along = c.name.length * 3.2 + 16
  const [hw, hh] = c.vertical ? [12, along] : [along, 12]
  return { cx: c.x, cy: c.y, hw: hw - 1, hh: hh - 1, angle: 0 }
}
const corners = (b: Box): Pt[] => {
  const [c, s] = [Math.cos(b.angle), Math.sin(b.angle)]
  return [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0], [0, -1], [0, 1], [-1, 0], [1, 0]].map(([fx, fy]) => ({
    x: b.cx + fx * b.hw * c - fy * b.hh * s,
    y: b.cy + fx * b.hw * s + fy * b.hh * c,
  }))
}
const angleBetween = (u: Pt, v: Pt) => {
  const a = Math.abs(Math.atan2(u.x * v.y - u.y * v.x, u.x * v.x + u.y * v.y))
  return (a * 180) / Math.PI
}

interface Case {
  name: string
  view: MapView
  free: ScreenRect
  reserved: ScreenRect[]
  /**
   * ¿Tienen que verse con su nombre junto a la marca (sin letreros del borde) todas las que lo
   * llevan? (Con el mapa completo: las principales, la de la perspectiva y las del foco.)
   */
  allLabels: boolean
  /** ¿El mapa muestra los accesos a la Av. España? (Explorar sí; las preguntas no.) */
  accesses: boolean
  /** Portadas que importan (preguntas y lecciones): solo ellas llevan nombre. */
  focus?: Set<string>
  /** Portada que lleva su nombre sí o sí (la de la perspectiva). */
  pinned?: string
  /**
   * Cuántos nombres pueden faltar (en una franja angosta o un celular chico, dos portadas muy
   * juntas no siempre caben pegadas a su marca: una se oculta hasta acercar).
   */
  maxMissing?: number
}

function check({ name, view, free, reserved, allLabels, accesses, focus, pinned, maxMissing = 0 }: Case) {
  const portalPinned = pinned ? new Set([pinned]) : undefined
  const layout = layoutOverlay(model, view, {
    streets: data.streets, reserved, free, names: true, arrows: true, places: true, ghost: false, revealed: new Set(), accesses, portalFocus: focus, portalPinned,
  })
  const S = (p: Pt) => toScreen(view, p)
  const oval = model.ovalExtent.map(S)
  const ovalCenter = oval.reduce((m, p) => ({ x: m.x + p.x / oval.length, y: m.y + p.y / oval.length }), { x: 0, y: 0 })
  const portals = new Map([...portalsOf(model), ...accessesOf(model)].map((p) => [p.id, p]))
  const labels = layout.entryBoxes
  const chips = layout.edgeChips
  const marks = new Map(layout.portalMarks.map((m) => [m.entryId, m]))

  // Los nombres dibujados son los mismos que dice la capa.
  const drawn = elements(layout.content).map((e) => String(e.key ?? '')).filter((k) => k.startsWith('entrada-nombre-'))
  expect(drawn.map((k) => k.replace('entrada-nombre-', '')).sort(), name).toEqual(labels.map((l) => l.entryId).sort())

  const seen = [...labels.map((l) => l.entryId), ...chips.map((c) => c.entryId)].sort()
  expect(new Set(seen).size, `${name}: una entrada aparece dos veces`).toBe(seen.length)
  const minor = minorNamesVisible(model, view)
  if (allLabels) {
    // (Un acceso de la perspectiva cuya marca no se dibuja con el óvalo completo, por estar
    // pegada a una portada, tampoco lleva nombre: aparece al acercar.)
    const expected = [...new Set([...(focus ?? MAJOR), ...(pinned && marks.has(pinned) ? [pinned] : [])])].sort()
    const got = labels.map((l) => l.entryId).filter((id) => expected.includes(id)).sort()
    const missing = expected.filter((id) => !got.includes(id))
    expect(missing.length, `${name}: faltan los nombres de ${missing.join(', ')}`).toBeLessThanOrEqual(maxMissing)
    if (pinned && marks.has(pinned)) expect(got, `${name}: falta el nombre de la perspectiva`).toContain(pinned)
    expect(chips, `${name}: no debe haber letreros en el borde`).toEqual([])
  }
  // Jerarquía (pulido final): con el óvalo completo, las secundarias y los accesos van sin nombre
  // (salvo la de la perspectiva o las del foco).
  if (!minor && !focus) {
    const extra = labels.map((l) => l.entryId).filter((id) => !MAJOR.includes(id) && id !== pinned)
    expect(extra, `${name}: secundarias con nombre con el óvalo completo`).toEqual([])
  }
  // Cada nombre va PEGADO a su marca: la línea de su avenida lo cruza, y empieza a lo sumo unos
  // pasos más allá de la Av. España y de la señal.
  for (const l of labels) {
    const m = marks.get(l.entryId)
    if (!m) continue
    const p = portals.get(l.entryId)!
    const tip = S({ x: p.at.x + p.dir.x, y: p.at.y + p.dir.y })
    const len = Math.hypot(tip.x - m.at.x, tip.y - m.at.y) || 1
    const d = { x: (tip.x - m.at.x) / len, y: (tip.y - m.at.y) / len }
    const rel = { x: l.box.cx - m.at.x, y: l.box.cy - m.at.y }
    const along = Math.abs(d.x) * l.box.hw + Math.abs(d.y) * l.box.hh
    const across = Math.abs(d.y) * l.box.hw + Math.abs(d.x) * l.box.hh
    expect(Math.abs(rel.x * -d.y + rel.y * d.x), `${name}: la avenida de ${l.entryId} no cruza su nombre`).toBeLessThan(across)
    const away = rel.x * d.x + rel.y * d.y - along
    expect(away, `${name}: el nombre de ${l.entryId} queda detrás de su marca`).toBeGreaterThan(0)
    // Si se acercara unos pasos más a su marca, chocaría con el óvalo o con su propia marca y señal.
    const back = (NEAR_STEPS + 1) * 5 + 1
    const closer: Box = { ...l.box, cx: l.box.cx - d.x * back, cy: l.box.cy - d.y * back }
    const markEnd = m.kind === 'access' ? m.r * 1.42 : portalSignOffset(m.r) + portalSignRadius(m.r) * 1.42
    const touches = corners(closer).some((q) => pointInPolygon(q, oval)) || away - back < markEnd + 2
    expect(touches, `${name}: el nombre de ${l.entryId} queda lejos de su marca (a ${away.toFixed(0)} px)`).toBe(true)
  }

  // ── Lado correcto ──
  for (const l of labels) {
    const m = marks.get(l.entryId)
    expect(m, `${name}: el nombre de ${l.entryId} está sin su marca`).toBeDefined()
    // (Que siga su avenida hacia afuera ya se revisó arriba.) El nombre queda del mismo lado del óvalo que su portada.
    const out = { x: m!.at.x - ovalCenter.x, y: m!.at.y - ovalCenter.y }
    expect(out.x * (l.box.cx - ovalCenter.x) + out.y * (l.box.cy - ovalCenter.y), `${name}: ${l.entryId} del otro lado`).toBeGreaterThan(0)
  }
  const fc = { x: free.x + free.width / 2, y: free.y + free.height / 2 }
  for (const c of chips) {
    // El letrero del borde está en la dirección REAL de su portada (vista desde el centro).
    const real = S(portals.get(c.entryId)!.at)
    const a = angleBetween({ x: c.x - fc.x, y: c.y - fc.y }, { x: real.x - fc.x, y: real.y - fc.y })
    expect(a, `${name}: el letrero de ${c.entryId} está a ${a.toFixed(0)}° de su dirección real`).toBeLessThan(60)
  }

  // ── Nada dentro del óvalo, nada encimado, nada sobre los botones ──
  const boxes = [
    ...labels.map((l) => ({ id: `nombre ${l.entryId}`, box: l.box })),
    ...chips.map((c) => ({ id: `letrero ${c.entryId}`, box: chipBox(c) })),
  ]
  for (const { id, box } of boxes) {
    expect(corners(box).some((p) => pointInPolygon(p, oval)), `${name}: ${id} cae dentro del óvalo`).toBe(false)
    for (const r of reserved) expect(boxesOverlap(box, rectToBox(r)), `${name}: ${id} tapa un botón`).toBe(false)
  }
  // La señal de entrada / salida de cada portada (pegada a su marca, sobre la avenida).
  const signs = [...marks.values()].filter((m) => m.kind === 'portal').map((m) => {
    const p = portals.get(m.entryId)!
    const tip = S({ x: p.at.x + p.dir.x, y: p.at.y + p.dir.y })
    const l = Math.hypot(tip.x - m.at.x, tip.y - m.at.y) || 1
    const at = portalSignAt(m.at, { x: (tip.x - m.at.x) / l, y: (tip.y - m.at.y) / l }, m.r)
    const r = portalSignRadius(m.r)
    return { id: `señal ${m.entryId}`, owner: m.entryId, box: { cx: at.x, cy: at.y, hw: r, hh: r, angle: 0 } }
  })
  const all = [
    ...boxes,
    ...[...marks.values()].map((m) => ({ id: `${m.kind === 'access' ? 'acceso' : 'portada'} ${m.entryId}`, box: { cx: m.at.x, cy: m.at.y, hw: m.r, hh: m.r, angle: 0 } })),
  ]
  // Ningún nombre ni letrero tapa una señal; y una señal no se encima con otra marca (salvo la suya).
  for (const sg of signs) {
    for (const b of boxes) expect(boxesOverlap(sg.box, b.box), `${name}: ${b.id} tapa la ${sg.id}`).toBe(false)
    for (const m of marks.values()) {
      if (m.entryId === sg.owner) continue
      expect(boxesOverlap(sg.box, { cx: m.at.x, cy: m.at.y, hw: m.r, hh: m.r, angle: 0 }), `${name}: la ${sg.id} tapa la marca de ${m.entryId}`).toBe(false)
    }
  }
  all.forEach((a, i) => all.slice(i + 1).forEach((b) => expect(boxesOverlap(a.box, b.box), `${name}: ${a.id} y ${b.id} se enciman`).toBe(false)))
}

// ── Explorar ───────────────────────────────────────────────────────
const EXPLORE: { name: string; W: number; H: number; wide: boolean; sheetIndex: number; chrome?: ExploreChrome; maxMissing?: number }[] = [
  // Con el óvalo completo llevan nombre las portadas principales y la de la perspectiva; las
  // secundarias y los accesos, al acercar (Fase 4, pulido final).
  { name: 'celular 390, panel cerrado', W: 390, H: 790, wide: false, sheetIndex: 0 },
  // Primera visita: el consejo de la perspectiva está a la vista (Ajustes, Paso 2).
  { name: 'celular 390, con el consejo', W: 390, H: 790, wide: false, sheetIndex: 0, chrome: { tip: true } },
  // (Con el panel a medio abrir el mapa es una franja.)
  // (En la franja y en el celular chico, con algunas perspectivas, una principal muy pegada a la
  // de la perspectiva se oculta hasta acercar: "si no cabe, se oculta antes de alejarse".)
  { name: 'celular 390, panel a la mitad', W: 390, H: 790, wide: false, sheetIndex: 1, maxMissing: 2 },
  { name: 'celular chico 360', W: 360, H: 590, wide: false, sheetIndex: 0, maxMissing: 1 },
  { name: 'compu 1280', W: 1280, H: 750, wide: true, sheetIndex: 0 },
  { name: 'compu 1280, con el consejo', W: 1280, H: 750, wide: true, sheetIndex: 0, chrome: { tip: true } },
  { name: 'compu 1280, panel plegado', W: 1280, H: 750, wide: true, sheetIndex: 0, chrome: { collapsed: true } },
]

describe('Portadas en Explorar (mapa completo)', () => {
  for (const sc of EXPLORE) {
    it(`${sc.name}: las principales (y la de la perspectiva) con su nombre, en todas las perspectivas`, () => {
      const sheet = sc.wide ? 0 : sheetSnaps(sc.H)[sc.sheetIndex]
      for (const p of PERSPECTIVES) {
        const view = overviewView(model, sc.wide, sc.W, sc.H, rotationOf(p), sc.sheetIndex, p, sc.chrome)
        const pinned = p.startsWith('entry:') ? p.slice(6) : undefined
        check({ name: `${sc.name} · ${p}`, view, free: freeFor(sc.wide, sc.W, sc.H, sheet, sc.chrome?.collapsed), reserved: reservedFor(sc.wide, sc.W, sc.H, sheet, sc.chrome), allLabels: true, accesses: true, pinned, maxMissing: sc.maxMissing })
      }
    })
  }
})

describe('Portadas en Explorar con zoom: los letreros del borde van en la dirección real', () => {
  // Se acerca a distintos puntos del óvalo: algunas portadas quedan fuera de la pantalla.
  const spots = ['plaza-de-armas', 'iglesia-santo-domingo', 'mercado-central', 'plazuela-el-recreo']
  for (const sc of EXPLORE.filter((e) => e.sheetIndex === 0)) {
    it(sc.name, () => {
      const sheet = sc.wide ? 0 : sheetSnaps(sc.H)[0]
      for (const p of PERSPECTIVES) {
        const base = overviewView(model, sc.wide, sc.W, sc.H, rotationOf(p), 0, p, sc.chrome)
        for (const id of spots) {
          for (const zoom of [1.6, 2.2]) {
            const at = model.landmarks.find((l) => l.id === id)!.at
            const view: MapView = { ...base, center: at, scale: Math.min(base.scale * zoom, ALL_PLACES_SCALE * 0.99) }
            check({ name: `${sc.name} · ${p} · ${id} ×${zoom}`, view, free: freeFor(sc.wide, sc.W, sc.H, sheet, sc.chrome?.collapsed), reserved: reservedFor(sc.wide, sc.W, sc.H, sheet, sc.chrome), allLabels: false, accesses: true })
          }
        }
      }
    })
  }
})

// ── Mapas de las preguntas: todas las portadas; con nombre, las que importan ──
// (En el celular, el mapa de la pregunta mide unos 390 × 330–430 px; en la compu, 880 × 750.)
const QUIZ = [
  { name: 'pregunta en celular', W: 390, H: 330 },
  { name: 'pregunta en celular alto', W: 390, H: 430 },
  { name: 'pregunta en la compu', W: 880, H: 750 },
]

describe('Portadas en los mapas de las preguntas', () => {
  for (const sc of QUIZ) {
    it(`${sc.name}: se ven todas; las que importan, con su nombre y sin letreros del borde`, () => {
      for (const p of PERSPECTIVES) {
        // Importa la portada de la perspectiva; con "Norte arriba", dos portadas cualquiera.
        const focus = new Set(p.startsWith('entry:') && PORTALS.includes(p.slice(6)) ? [p.slice(6)] : ['av-larco', 'av-mansiche'])
        const view = quizMapView(model, rotationOf(p), sc.W, sc.H, false, focus)
        check({ name: `${sc.name} · ${p}`, view, free: { x: 0, y: 0, width: sc.W, height: sc.H }, reserved: quizReserved(sc.W, sc.H), allLabels: true, accesses: false, focus })
        // Las marcas de TODAS las portadas se ven (atenuadas las que no importan).
        const layout = layoutOverlay(model, view, { streets: data.streets, reserved: quizReserved(sc.W, sc.H), free: { x: 0, y: 0, width: sc.W, height: sc.H }, names: true, arrows: true, places: true, ghost: false, revealed: new Set(), accesses: false, portalFocus: focus })
        expect(layout.portalMarks.map((m) => m.entryId).sort(), `${sc.name} · ${p}`).toEqual(PORTALS)
      }
    })
  }

  it('el óvalo sigue siendo grande: ocupa al menos la mitad del lado corto del mapa', () => {
    for (const sc of QUIZ) {
      for (const p of PERSPECTIVES) {
        const view = quizMapView(model, rotationOf(p), sc.W, sc.H, false, new Set([p.slice(6)]))
        const pts = model.ovalExtent.map((q) => toScreen(view, q))
        const w = Math.max(...pts.map((q) => q.x)) - Math.min(...pts.map((q) => q.x))
        const h = Math.max(...pts.map((q) => q.y)) - Math.min(...pts.map((q) => q.y))
        expect(Math.max(w / sc.W, h / sc.H), `${sc.name} · ${p}`).toBeGreaterThan(0.5)
      }
    }
  })
})

// Claves repetidas entre hermanos (React avisa "two children with the same key"). Pasó con las
// flechas: la calzada "gamarra-2" y la cuadra "gamarra-2" daban las dos `flecha-gamarra-2`.
describe('claves únicas en la capa de arriba', () => {
  function repeatedKeys(node: ReactNode, out: string[] = []): string[] {
    const kids = (Array.isArray(node) ? node : [node]).flat(Infinity as 1) as ReactNode[]
    const keys = kids.filter(isValidElement).map((e) => e.key).filter((k): k is string => k !== null)
    out.push(...keys.filter((k, i) => keys.indexOf(k) !== i))
    for (const e of kids.filter(isValidElement)) repeatedKeys((e.props as { children?: ReactNode }).children, out)
    return out
  }
  const gamarra = model.streets.find((s) => s.segmentId === 'gamarra-1')!
  const mid = gamarra.points[Math.floor(gamarra.points.length / 2)]
  it('ni de lejos ni de cerca, en ningún giro, dos elementos hermanos comparten clave', () => {
    for (const rotationDeg of [0, 45, 135, 270])
      for (const scale of [0.5, 1, 2, 4, 7]) {
        const view: MapView = { rotationDeg, center: mid, scale, width: 800, height: 700 }
        const layout = layoutOverlay(model, view, {
          streets: data.streets, reserved: [], free: { x: 0, y: 0, width: 800, height: 700 }, names: true, arrows: true, places: true, ghost: false, revealed: new Set(), accesses: true,
        })
        expect(repeatedKeys(layout.content), `giro ${rotationDeg}°, escala ${scale}`).toEqual([])
      }
  })
})
