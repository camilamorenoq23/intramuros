import { describe, expect, it } from 'vitest'
import { isValidElement, type ReactElement, type ReactNode } from 'react'
import * as data from '../data/index.ts'
import { ALL_PLACES_SCALE, buildCityMap, pointInPolygon, type Pt } from '../logic/cityMap.ts'
import { freeFor, overviewView, reservedFor, sheetSnaps, type ExploreChrome } from '../logic/exploreLayout.ts'
import { toScreen, type MapView } from '../logic/mapView.ts'
import { perspectiveRotation, type PerspectiveId } from '../logic/perspective.ts'
import { accessesOf, accessNamesVisible, portalSignAt, portalSignRadius, portalsOf } from '../logic/portals.ts'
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
const WITH_ACCESSES = [...PORTALS, ...data.accesses.map((a) => a.id)].sort()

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
  /** ¿Tienen que verse todas con su nombre junto a la marca (sin letreros del borde)? */
  all8Labels: boolean
  /** ¿El mapa muestra los accesos a la Av. España? (Explorar sí; las preguntas no.) */
  accesses: boolean
  /**
   * ¿Tienen que estar los nombres de TODOS los accesos? (En 390 y 1280 px, sí. En un celular
   * chico, un acceso puede ir sin nombre o sin marca si no cabe sin achicar mucho el óvalo.)
   */
  allAccesses?: boolean
  /** Portadas que importan (preguntas y lecciones): solo ellas llevan nombre. */
  focus?: Set<string>
  /** Cuántos letreros en el borde se permiten (si no tienen que estar todos los nombres). */
  maxChips?: number
}

function check({ name, view, free, reserved, all8Labels, accesses, allAccesses = true, focus, maxChips }: Case) {
  const layout = layoutOverlay(model, view, {
    streets: data.streets, reserved, free, names: true, arrows: true, places: true, ghost: false, revealed: new Set(), accesses, portalFocus: focus,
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
  if (all8Labels) {
    const expected = focus ? [...focus].sort() : accesses && allAccesses ? WITH_ACCESSES : PORTALS
    const got = labels.map((l) => l.entryId).filter((id) => expected.includes(id)).sort()
    expect(got, `${name}: faltan los nombres de ${expected.filter((id) => !got.includes(id)).join(', ')} · letreros: ${chips.map((c) => c.entryId).join(', ')}`).toEqual(expected)
    expect(chips, `${name}: no debe haber letreros en el borde`).toEqual([])
  } else {
    if (maxChips !== undefined) expect(chips.length, `${name}: demasiados letreros en el borde (${chips.map((c) => c.entryId).join(', ')})`).toBeLessThanOrEqual(maxChips)
    // Toda portada que se ve tiene su nombre (o, si no cupo, su letrero en el borde)…
    // …salvo que esté pegada al borde de la pantalla (o a un control flotante, como el consejo)
    // y su nombre se saldría (al acercarse, el óvalo llena la pantalla y no queda lugar afuera
    // para un letrero).
    const toBox = (p: { x: number; y: number }, r: ScreenRect) =>
      Math.hypot(Math.max(r.x - p.x, 0, p.x - r.x - r.width), Math.max(r.y - p.y, 0, p.y - r.y - r.height))
    const accessNames = accessNamesVisible(model, view)
    for (const [id, m] of marks) {
      if (seen.includes(id) || (focus && !focus.has(id))) continue
      // En el celular, con el óvalo completo, los accesos van sin nombre (aparece al acercar).
      if (m.kind === 'access' && !accessNames) continue
      const edge = Math.min(
        m.at.x - free.x, free.x + free.width - m.at.x, m.at.y - free.y, free.y + free.height - m.at.y,
        ...reserved.map((r) => toBox(m.at, r)),
      )
      expect(edge, `${name}: ${id} se ve sin nombre lejos del borde`).toBeLessThan(130)
    }
  }

  // En el celular, con el óvalo completo: ningún acceso lleva nombre (Ajustes 2, Paso 1).
  if (!accessNamesVisible(model, view)) expect(labels.filter((l) => l.kind === 'access'), `${name}: accesos con nombre`).toEqual([])

  // ── Lado correcto ──
  for (const l of labels) {
    const m = marks.get(l.entryId)
    expect(m, `${name}: el nombre de ${l.entryId} está sin su marca`).toBeDefined()
    const p = portals.get(l.entryId)!
    const dir = { x: S({ x: p.at.x + p.dir.x, y: p.at.y + p.dir.y }).x - m!.at.x, y: S({ x: p.at.x + p.dir.x, y: p.at.y + p.dir.y }).y - m!.at.y }
    const toLabel = { x: l.box.cx - m!.at.x, y: l.box.cy - m!.at.y }
    // El nombre está en la línea de su avenida, hacia afuera (el de un acceso puede correrse
    // un poco hacia un costado si la línea está ocupada)…
    const maxOff = l.kind === 'access' ? 36 : 3
    expect(angleBetween(toLabel, dir), `${name}: el nombre de ${l.entryId} no sigue su avenida hacia afuera`).toBeLessThan(maxOff)
    // …y del mismo lado del óvalo que su portada.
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
const EXPLORE: { name: string; W: number; H: number; wide: boolean; sheetIndex: number; allAccesses: boolean; maxChips?: number; chrome?: ExploreChrome }[] = [
  // En el celular, con el óvalo completo, solo las portadas llevan nombre: los accesos, al acercar
  // (Ajustes 2, Paso 1). Con 14 portadas, si se entra por una avenida (el encuadre incluye su tramo
  // de afuera), hasta 2 nombres pueden ir como letrero en el borde, en su dirección real.
  { name: 'celular 390, panel cerrado', W: 390, H: 790, wide: false, sheetIndex: 0, allAccesses: false, maxChips: 2 },
  // Primera visita: el consejo de la perspectiva está a la vista (Ajustes, Paso 2).
  { name: 'celular 390, con el consejo', W: 390, H: 790, wide: false, sheetIndex: 0, allAccesses: false, maxChips: 2, chrome: { tip: true } },
  // (Con el panel a medio abrir el mapa es una franja.)
  { name: 'celular 390, panel a la mitad', W: 390, H: 790, wide: false, sheetIndex: 1, allAccesses: false, maxChips: 3 },
  { name: 'celular chico 360', W: 360, H: 590, wide: false, sheetIndex: 0, allAccesses: false, maxChips: 3 },
  { name: 'compu 1280', W: 1280, H: 750, wide: true, sheetIndex: 0, allAccesses: true },
  // (Con el consejo abierto, un acceso pegado a una portada puede quedar sin nombre hasta acercar.)
  { name: 'compu 1280, con el consejo', W: 1280, H: 750, wide: true, sheetIndex: 0, allAccesses: false, chrome: { tip: true } },
  { name: 'compu 1280, panel plegado', W: 1280, H: 750, wide: true, sheetIndex: 0, allAccesses: true, chrome: { collapsed: true } },
]

describe('Portadas en Explorar (mapa completo)', () => {
  for (const sc of EXPLORE) {
    it(`${sc.name}: todas las portadas y los accesos con su nombre, en todas las perspectivas`, () => {
      const sheet = sc.wide ? 0 : sheetSnaps(sc.H)[sc.sheetIndex]
      for (const p of PERSPECTIVES) {
        const view = overviewView(model, sc.wide, sc.W, sc.H, rotationOf(p), sc.sheetIndex, p, sc.chrome)
        const maxChips = sc.maxChips ?? 0
        check({ name: `${sc.name} · ${p}`, view, free: freeFor(sc.wide, sc.W, sc.H, sheet, sc.chrome?.collapsed), reserved: reservedFor(sc.wide, sc.W, sc.H, sheet, sc.chrome), all8Labels: !maxChips, accesses: true, allAccesses: sc.allAccesses, maxChips })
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
            check({ name: `${sc.name} · ${p} · ${id} ×${zoom}`, view, free: freeFor(sc.wide, sc.W, sc.H, sheet, sc.chrome?.collapsed), reserved: reservedFor(sc.wide, sc.W, sc.H, sheet, sc.chrome), all8Labels: false, accesses: true })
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
        check({ name: `${sc.name} · ${p}`, view, free: { x: 0, y: 0, width: sc.W, height: sc.H }, reserved: quizReserved(sc.W, sc.H), all8Labels: true, accesses: false, focus })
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
