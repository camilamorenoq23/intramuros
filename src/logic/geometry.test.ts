import { describe, expect, it } from 'vitest'
import {
  entries,
  intersections,
  landmarks,
  plazuelaElRecreoShape,
  ringShape,
  segments,
  streets,
} from '../data/index.ts'
import { blockAt, findBlocks, landmarkLatLon, pointInPolygon } from './blocks.ts'
import { describeBlock, orderBlockStreets } from './describe.ts'
import { buildRealLayout } from './layout.ts'
import { createLocalProjection, distanceMeters } from './projection.ts'

// Pruebas de la geometría real (coordenadas de OpenStreetMap).

const nodeById = new Map(intersections.map((n) => [n.id, n]))

// Cuadras reales fuera del rango 40–200 m, revisadas una por una (medidas con OSM).
// Aceptadas como excepciones al cerrar la Fase 1. No son errores de datos: todas
// están en el borde del óvalo, donde las calles llegan a la Av. España muy cerca
// de otro cruce, o el anillo no tiene cruces en un tramo largo.
const SHORT_OR_LONG_SEGMENTS: Record<string, string> = {
  'colon-1': '17 m: Colón llega a la Av. España casi junto a su cruce con Zepita (O3).',
  'colon-8': '27 m: Colón llega a la Av. España casi junto a su cruce con Grau (O2).',
  'av-espana-27': '25 m: A. Ugarte y Ayacucho llegan al anillo casi juntas (O1).',
  'bolognesi-1': '22 m: Bolognesi nace en la Av. España justo antes de cruzar Grau (O10).',
  'grau-7': '17 m: Grau termina en la Av. España justo después de cruzar Bolognesi (O10).',
  'av-espana-25': '26 m: Bolognesi y Grau llegan al anillo casi juntas (O10).',
  'av-espana-5': '336 m: tramo del anillo entre San Martín y Bolognesi sin calles que lo crucen.',
  'av-espana-21': '207 m: tramo del anillo entre Junín y Gamarra, apenas sobre el límite.',
}

describe('coordenadas reales', () => {
  it('toda esquina tiene lat/lon dentro del Centro de Trujillo', () => {
    for (const n of intersections) {
      expect(Number.isFinite(n.lat) && Number.isFinite(n.lon), n.id).toBe(true)
      expect(n.lat, n.id).toBeGreaterThan(-8.125)
      expect(n.lat, n.id).toBeLessThan(-8.098)
      expect(n.lon, n.id).toBeGreaterThan(-79.042)
      expect(n.lon, n.id).toBeLessThan(-79.015)
    }
  })

  it('las esquinas vecinas de una misma calle están entre 40 y 200 metros', () => {
    const outOfRange = segments
      .filter((s) => !(s.id in SHORT_OR_LONG_SEGMENTS))
      .map((s) => ({ id: s.id, m: distanceMeters(nodeById.get(s.from)!, nodeById.get(s.to)!) }))
      .filter(({ m }) => m < 40 || m > 200)
      .map(({ id, m }) => `${id}: ${m.toFixed(0)} m`)
    expect(outOfRange).toEqual([])
  })

  it('las excepciones de distancia siguen siendo ciertas', () => {
    for (const id of Object.keys(SHORT_OR_LONG_SEGMENTS)) {
      const s = segments.find((x) => x.id === id)
      expect(s, id).toBeDefined()
      const m = distanceMeters(nodeById.get(s!.from)!, nodeById.get(s!.to)!)
      expect(m < 40 || m > 200, `${id} ya está en rango: quítalo de la lista`).toBe(true)
    }
  })

  it('la proyección local ida y vuelta devuelve el mismo punto', () => {
    const proj = createLocalProjection({ lat: -8.1116, lon: -79.0288 })
    const p = { lat: -8.1150, lon: -79.0250 }
    const back = proj.toLatLon(proj.toMeters(p))
    expect(back.lat).toBeCloseTo(p.lat, 9)
    expect(back.lon).toBeCloseTo(p.lon, 9)
    // 1 milésima de grado de latitud ≈ 110,6 m
    expect(proj.toMeters({ lat: -8.1106, lon: -79.0288 }).y).toBeCloseTo(110.6, 0)
  })

  it('la forma de la Av. España es un anillo cerrado', () => {
    expect(ringShape.length).toBeGreaterThan(10)
    expect(ringShape[0]).toEqual(ringShape.at(-1))
  })

  it('la Plazuela El Recreo tiene forma (desde OSM)', () => {
    expect(plazuelaElRecreoShape.length).toBeGreaterThan(3)
  })

  it('cada entrada tiene un punto real fuera del anillo, a 80–250 m de donde nace', () => {
    for (const e of entries) {
      const d = distanceMeters(nodeById.get(e.intersectionId)!, { lat: e.outerLat, lon: e.outerLon })
      expect(d, e.id).toBeGreaterThan(80)
      expect(d, e.id).toBeLessThan(250)
    }
  })
})

describe('manzanas', () => {
  const blocks = findBlocks(intersections, segments)
  // La Plazuela El Recreo está SOBRE Pizarro (no dentro de una manzana): tiene su propia prueba.
  // El Recreo ocupa dos manzanas (Pizarro la atraviesa) y el paseo es una calle: no están en una sola.
  const inBlocks = landmarks.filter((l) => l.id !== 'plazuela-el-recreo' && l.category !== 'walk')
  /** La manzana cuyas calles son exactamente las de la descripción del lugar. */
  const describedBlock = (streetIds: string[]) =>
    blocks.filter((b) => b.streetIds.join() === [...streetIds].sort().join())

  it('la descripción de cada lugar está escrita en el orden estándar', () => {
    for (const l of landmarks.filter((x) => x.category !== 'walk')) {
      expect(l.streets, `${l.id}: ${describeBlock(l.streets, streets)}`).toEqual(
        orderBlockStreets(l.streets, streets),
      )
    }
  })

  it('el ícono de cada lugar (esquema) cae dentro de la manzana de su descripción', () => {
    for (const l of inBlocks) {
      const block = blockAt(l, blocks, intersections)
      expect(block, `${l.id} no cae en ninguna manzana`).not.toBeNull()
      expect(describeBlock(block!.streetIds, streets), l.id).toBe(describeBlock(l.streets, streets))
    }
  })

  it('el punto real de cada lugar cae dentro de la manzana de su descripción', () => {
    for (const l of inBlocks) {
      const candidates = describedBlock(l.streets)
      expect(candidates.length, `${l.id}: no existe la manzana "${describeBlock(l.streets, streets)}"`).toBeGreaterThan(0)
      const real = landmarkLatLon(l, blocks, intersections)!
      const asPoint = (p: { lat: number; lon: number }) => ({ x: p.lon, y: p.lat })
      const inside = candidates.some((b) =>
        pointInPolygon(asPoint(real), b.cornerIds.map((id) => asPoint(nodeById.get(id)!))),
      )
      expect(inside, `${l.id} queda fuera de "${describeBlock(l.streets, streets)}"`).toBe(true)
    }
  })

  it('en la vista Real, el punto dibujado de cada lugar también queda dentro de su manzana', () => {
    // (cuando varios lugares comparten manzana se separan un poco para que se lean)
    const layout = buildRealLayout({ intersections, segments, landmarks, entries }, ringShape, {
      'plazuela-el-recreo': plazuelaElRecreoShape,
    })
    for (const l of inBlocks) {
      const drawn = layout.landmark.get(l.id)!
      const inside = describedBlock(l.streets).some((b) =>
        pointInPolygon(drawn, b.cornerIds.map((id) => layout.node.get(id)!)),
      )
      expect(inside, `${l.id} se dibuja fuera de su manzana`).toBe(true)
    }
  })

  it('la Plazuela El Recreo está sobre Pizarro, entre las calles de su descripción', () => {
    const plazuela = landmarks.find((l) => l.id === 'plazuela-el-recreo')!
    const center = landmarkLatLon(plazuela, blocks, intersections, plazuelaElRecreoShape)!
    const proj = createLocalProjection(center)
    /** Distancia (m) del centro de la plazuela a una cuadra. */
    const distanceTo = (s: (typeof segments)[number]) => {
      const [a, b] = [s.from, s.to].map((id) => proj.toMeters(nodeById.get(id)!))
      const t = Math.max(0, Math.min(1, -(a.x * (b.x - a.x) + a.y * (b.y - a.y)) / ((b.x - a.x) ** 2 + (b.y - a.y) ** 2)))
      return Math.hypot(a.x + t * (b.x - a.x), a.y + t * (b.y - a.y))
    }
    // Pizarro llega a la Av. España por sus dos extremos: se toma el tramo más cercano a la plazuela real.
    const stretch = segments
      .filter((s) => s.streetId === 'pizarro' && [s.from, s.to].some((id) => nodeById.get(id)!.streets.includes('av-espana')))
      .reduce((m, s) => (distanceTo(s) < distanceTo(m) ? s : m))
    // Su centro real queda a menos de 40 m de ese tramo...
    expect(distanceTo(stretch)).toBeLessThan(40)
    // ...y las calles de su descripción son las de las dos esquinas de ese tramo.
    const ends = [nodeById.get(stretch.from)!, nodeById.get(stretch.to)!]
    expect([...plazuela.streets].sort()).toEqual([...new Set(ends.flatMap((n) => n.streets))].sort())
  })

  it('cada lugar tiene posición real cerca de su ícono en el esquema', () => {
    for (const l of landmarks) {
      const shape = l.id === 'plazuela-el-recreo' ? plazuelaElRecreoShape : undefined
      const real = landmarkLatLon(l, blocks, intersections, shape)
      expect(real, l.id).not.toBeNull()
      // La manzana más grande del centro mide unos 150 m: el centro no puede quedar lejos del óvalo.
      const center = { lat: -8.1116, lon: -79.0288 }
      expect(distanceMeters(center, real!), l.id).toBeLessThan(1000)
    }
  })
})
