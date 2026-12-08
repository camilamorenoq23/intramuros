import { describe, expect, it } from 'vitest'
import {
  carriageways,
  contextLines,
  entries,
  footways,
  intersections,
  landmarkBuildings,
  referencePoints,
  landmarks,
  mapAreas,
  segments,
  streets,
} from '../data/index.ts'
import { findBlocks } from './blocks.ts'
import { buildCityMap, centroid, dist, insetPolygon, pointInPolygon, polygonArea } from './cityMap.ts'
import { fitView, readableAngle, toScreen } from './mapView.ts'

// Pruebas del modelo del dibujo (Fase 2) y de la cámara del mapa.

const model = buildCityMap({
  streets, intersections, segments, landmarks, entries,
  areas: mapAreas, footways, carriageways,
  buildings: landmarkBuildings, contextLines, references: referencePoints,
})

describe('Datos de OSM para el dibujo (Fase 2)', () => {
  it('todas las áreas, caminos y calzadas vienen de OSM', () => {
    for (const x of [...mapAreas, ...footways, ...carriageways]) expect(x.source).toBe('osm')
  })

  it('la Plaza de Armas tiene su forma, pasto, caminos y el monumento', () => {
    const ids = mapAreas.map((a) => a.id)
    expect(ids).toContain('plaza-de-armas')
    expect(ids.some((id) => id.startsWith('plaza-de-armas-grass'))).toBe(true)
    expect(ids.some((id) => id.startsWith('plaza-de-armas-monument'))).toBe(true)
    expect(footways.some((f) => f.id.startsWith('plaza-de-armas-camino'))).toBe(true)
  })

  it('la Av. España tiene dos calzadas cerradas y Gamarra dos calzadas junto al jardín', () => {
    const ring = carriageways.filter((c) => c.streetId === 'av-espana')
    expect(ring).toHaveLength(2)
    for (const c of ring) expect(c.points[0]).toEqual(c.points.at(-1))
    expect(carriageways.filter((c) => c.streetId === 'gamarra')).toHaveLength(2)
    expect(mapAreas.find((a) => a.name === 'Paseo Las Letras')).toBeDefined()
  })
})

describe('Modelo del dibujo', () => {
  it('dibuja todas las manzanas menos el triangulito de O10 (Bolognesi × Grau junto a la Av. España)', () => {
    const faces = findBlocks(intersections, segments)
    const drawn = new Set(model.blocks.map((b) => b.cornerIds.join()))
    const missing = faces.filter((f) => !drawn.has(f.cornerIds.join()))
    expect(missing).toHaveLength(1)
    expect([...missing[0].cornerIds].sort()).toEqual(['bolognesi-grau', 'espana-bolognesi-izquierda', 'espana-grau-arriba'])
  })

  it('ninguna manzana queda como "mancha" (todas tienen un tamaño razonable)', () => {
    for (const b of model.blocks) expect(polygonArea(b.points)).toBeGreaterThan(80)
  })

  it('la manzana de la Plaza de Armas se pinta como plaza', () => {
    expect(model.blocks.filter((b) => b.isSquare)).toHaveLength(1)
  })

  it('la cuadra de Gamarra entre la Av. España y Zepita se dibuja con sus dos calzadas', () => {
    expect([...model.splitSegmentIds]).toEqual(['gamarra-1'])
  })

  it('Pizarro no se pinta encima de la Plazuela El Recreo', () => {
    const hidden = model.streets.filter((s) => s.hidden).map((s) => s.segmentId)
    expect(hidden).toEqual(['pizarro-9']) // Estete → Av. España
  })

  it('ubica los 39 lugares', () => {
    expect(model.landmarks).toHaveLength(landmarks.length)
  })

  it('el ícono de El Recreo está sobre su pileta', () => {
    const fountain = model.areas.find((a) => a.id.startsWith('plazuela-el-recreo-fountain'))!
    const icon = model.landmarks.find((l) => l.id === 'plazuela-el-recreo')!.at
    expect(dist(icon, centroid(fountain.points.slice(0, -1)))).toBeLessThan(3)
  })
})

describe('Paso B: edificios y contexto de afuera', () => {
  it('cada edificio es de un lugar que existe, viene de OSM y no se repite', () => {
    const ids = new Set(landmarks.map((l) => l.id))
    for (const b of landmarkBuildings) {
      expect(ids.has(b.landmarkId)).toBe(true)
      expect(b.source).toBe('osm')
    }
    expect(new Set(landmarkBuildings.map((b) => b.landmarkId)).size).toBe(landmarkBuildings.length)
  })

  it('los edificios quedan dentro de su manzana (no pisan la calle)', () => {
    expect(model.buildings.length).toBeGreaterThan(25)
    for (const b of model.buildings) {
      const c = centroid(b.points)
      expect(model.blocks.some((k) => pointInPolygon(c, k.points))).toBe(true)
    }
  })

  it('afuera del óvalo siguen el Estadio Mansiche, el Coliseo Gran Chimú y la UNT (ahora como puntos de referencia)', () => {
    const outside = referencePoints.filter((r) => !r.inside).map((r) => r.id)
    for (const id of ['coliseo-gran-chimu', 'estadio-mansiche', 'universidad-nacional-de-trujillo']) expect(outside).toContain(id)
    expect(contextLines.length).toBeGreaterThan(100)
  })
})

describe('Geometría y cámara', () => {
  it('achicar un cuadrado de 100 m dejando 10 m por lado deja 80 × 80 m', () => {
    const square = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }]
    expect(polygonArea(insetPolygon(square, [10, 10, 10, 10]))).toBeCloseTo(6400)
  })

  it('un triángulo chico desaparece al dejar el ancho de las calles', () => {
    const tiny = [{ x: 0, y: 0 }, { x: 15, y: 0 }, { x: 0, y: 15 }]
    expect(insetPolygon(tiny, [8, 8, 8])).toEqual([])
  })

  it('los textos nunca quedan de cabeza', () => {
    for (let deg = -180; deg < 180; deg += 15) {
      const r = (deg * Math.PI) / 180
      const a = readableAngle(Math.cos(r), Math.sin(r))
      expect(a).toBeGreaterThanOrEqual(-90)
      expect(a).toBeLessThan(90)
    }
  })

  it('con el norte a 135° (como la imagen), el norte apunta abajo a la derecha', () => {
    const view = { rotationDeg: 135, center: { x: 0, y: 0 }, scale: 1, width: 0, height: 0 }
    const north = toScreen(view, { x: 0, y: -1 }) // en el plano, el norte es y negativa
    expect(north.x).toBeGreaterThan(0)
    expect(north.y).toBeGreaterThan(0)
  })

  it('el encuadre completo deja todo el mapa dentro de la pantalla', () => {
    const view = fitView(model.extent, 135, 390, 750, 10)
    for (const p of model.extent.map((q) => toScreen(view, q))) {
      expect(p.x).toBeGreaterThanOrEqual(9.9)
      expect(p.x).toBeLessThanOrEqual(380.1)
      expect(p.y).toBeGreaterThanOrEqual(9.9)
      expect(p.y).toBeLessThanOrEqual(740.1)
    }
  })

  it('con un panel abajo, el óvalo se encuadra en el espacio que queda libre', () => {
    const pad = { top: 4, right: 4, bottom: 60, left: 4 }
    const view = fitView(model.ovalExtent, 135, 390, 750, pad)
    for (const p of model.ovalExtent.map((q) => toScreen(view, q))) {
      expect(p.x).toBeGreaterThanOrEqual(3.9)
      expect(p.x).toBeLessThanOrEqual(386.1)
      expect(p.y).toBeGreaterThanOrEqual(3.9)
      expect(p.y).toBeLessThanOrEqual(690.1)
    }
  })
})
