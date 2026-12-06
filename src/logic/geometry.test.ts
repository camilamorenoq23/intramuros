import { describe, expect, it } from 'vitest'
import {
  entries,
  intersections,
  landmarks,
  plazuelaElRecreoShape,
  ringShape,
  segments,
} from '../data/index.ts'
import { blockAt, findBlocks, landmarkLatLon } from './blocks.ts'
import { createLocalProjection, distanceMeters } from './projection.ts'

// Pruebas de la geometría real (coordenadas de OpenStreetMap).

const nodeById = new Map(intersections.map((n) => [n.id, n]))

// Cuadras reales fuera del rango 40–200 m, revisadas una por una (medidas con OSM).
// No son errores de datos: todas están en el borde del óvalo, donde las calles
// llegan a la Av. España muy cerca de otro cruce, o el anillo no tiene cruces en un tramo largo.
const SHORT_OR_LONG_SEGMENTS: Record<string, string> = {
  'colon-1': '17 m: Colón llega a la Av. España casi junto a su cruce con Zepita (O3).',
  'colon-8': '27 m: Colón llega a la Av. España casi junto a su cruce con Grau (O2).',
  'av-espana-26': '25 m: A. Ugarte y Ayacucho llegan al anillo casi juntas (O1).',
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

  it('cada lugar está en una manzana rodeada por sus calles', () => {
    for (const l of landmarks) {
      // La Plazuela está SOBRE Pizarro (no dentro de una manzana): se ubica por su forma.
      if (l.id === 'plazuela-el-recreo') continue
      const block = blockAt(l, blocks, intersections)
      expect(block, `${l.id} no cae en ninguna manzana`).not.toBeNull()
      expect(block!.streetIds, l.id).toEqual([...l.streets].sort())
    }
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
