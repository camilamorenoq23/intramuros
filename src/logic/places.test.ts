import { describe, expect, it } from 'vitest'
import * as data from '../data/index.ts'
import { CATEGORY_LABELS } from '../components/categories.ts'
import { buildCityMap } from './cityMap.ts'
import { referenceInfo, type ExploreData } from './explore.ts'
import { entryLandmarkPicks } from './perspective.ts'
import { buildSession, type SessionLevel } from './questions/engine.ts'
import { QUESTION_TYPES, type QuizContext } from './questions/types.ts'
import { buildSearchIndex, search } from './search.ts'

// Lugares definitivos (Fase 4, Paso 3): la lista de Camila, ubicada con OSM.
// Los puntos de referencia ayudan a orientarse pero NO entran a las preguntas.

const model = buildCityMap({ ...data, areas: data.mapAreas, buildings: data.landmarkBuildings, references: data.referencePoints })
const REMOVED = ['Chifa Chung Heng', 'Inversiones Lima', 'Copy Ventas', 'Tiendas Boris', 'Fito Pan', 'Walon']
const ids = new Set(data.landmarks.map((l) => l.id))

describe('Lugares que entran a las preguntas', () => {
  it('están los que pidió Camila (y no los quitados)', () => {
    for (const id of [
      'plaza-de-armas', 'plazuela-el-recreo', 'plazuela-pinillos', 'paseo-peatonal-pizarro',
      'catedral-de-trujillo', 'iglesia-el-carmen', 'iglesia-la-merced', 'iglesia-de-belen', 'iglesia-santa-ana', 'iglesia-santa-clara',
      'casa-de-gobierno', 'corte-superior', 'unt-local-central', 'casa-urquiaga', 'palacio-iturregui', 'casa-de-la-emancipacion',
      'casa-ganoza-chopitea', 'museo-del-juguete', 'bcp', 'bbva', 'interbank', 'banco-de-la-nacion',
    ]) expect(ids.has(id), id).toBe(true)
    const names = data.landmarks.map((l) => l.name)
    for (const name of REMOVED) expect(names).not.toContain(name)
  })

  it('Boulevard, El Virrey, Plaza Vea y Bomberos pasaron a puntos de referencia', () => {
    for (const id of ['boulevard', 'el-virrey', 'plaza-vea', 'bomberos']) {
      expect(ids.has(id), id).toBe(false)
      expect(data.referencePoints.some((r) => r.id === id), id).toBe(true)
    }
  })

  it('el museo lleva su nombre de OSM: "Museo de Juguete" (y se encuentra también como "del Juguete")', () => {
    expect(data.landmarks.find((l) => l.id === 'museo-del-juguete')!.name).toBe('Museo de Juguete')
  })

  it('cada lugar ubicado con OSM dice de qué elemento sale y cae dentro del óvalo', () => {
    for (const l of data.landmarks.filter((x) => x.source === 'osm')) {
      expect(l.osmId, l.id).toMatch(/^(node|way|relation)\/\d+$/)
      // El centro está a menos de 1 km del de la Plaza de Armas.
      expect(Math.abs(l.lat + 8.1118) < 0.009 && Math.abs(l.lon + 79.0287) < 0.009, l.id).toBe(true)
    }
  })

  it('los bancos de Gamarra (BCP, BBVA, Interbank) dan a Gamarra', () => {
    for (const id of ['bcp', 'bbva', 'interbank']) expect(data.landmarks.find((l) => l.id === id)!.streets).toContain('gamarra')
  })

  it('los alias sirven para buscar', () => {
    const index = buildSearchIndex(data as ExploreData, (c) => CATEGORY_LABELS[c as keyof typeof CATEGORY_LABELS])
    const first = (q: string) => search(index, q)[0]?.target
    expect(first('plaza mayor')).toEqual({ kind: 'landmark', id: 'plaza-de-armas' })
    expect(first('prefectura')).toEqual({ kind: 'landmark', id: 'casa-de-gobierno' })
    expect(first('museo del juguete')).toEqual({ kind: 'landmark', id: 'museo-del-juguete' })
    expect(search(index, 'la merced').map((r) => r.target.id)).toContain('plazuela-pinillos')
    expect(first('boulevard')).toEqual({ kind: 'reference', id: 'boulevard' })
  })

  it('el paseo no tiene ícono: su recorrido es el tramo peatonal de Pizarro (de Orbegoso a Estete)', () => {
    const walk = model.landmarks.find((l) => l.id === 'paseo-peatonal-pizarro')!
    expect(walk.path!.length).toBe(5)
    expect(walk.cornerIds).toEqual([])
  })

  it('Fase 5: los campos de la ficha están listos y se guardó la etiqueta wikidata de OSM', () => {
    expect(data.landmarks.find((l) => l.id === 'iglesia-la-merced')!.wikidata).toBe('Q5912483')
    expect(data.landmarks.find((l) => l.id === 'palacio-iturregui')!.wikidata).toBe('Q41843104')
    expect(data.referencePoints.find((r) => r.id === 'estadio-mansiche')!.wikidata).toBe('Q539837')
  })
})

describe('Puntos de referencia', () => {
  it('están todos, con su forma de OSM (salvo el Baluarte Herrera, que confirmó Camila)', () => {
    for (const id of [
      'estadio-mansiche', 'coliseo-gran-chimu', 'universidad-nacional-de-trujillo', 'baluarte-herrera', 'apiat', 'boulevard',
      'el-virrey', 'zona-franca', 'plaza-vea', 'bomberos', 'muralla-av-espana', 'portada-de-la-sierra', 'piscina-olimpica',
    ]) {
      const r = data.referencePoints.find((x) => x.id === id)
      expect(r, id).toBeDefined()
      if (id === 'baluarte-herrera') expect(r!.source).toBe('confirmado-camila')
      else expect(r!.points?.length, id).toBeGreaterThan(3)
    }
  })

  it('el Estadio Mansiche es un óvalo grande junto a la Av. España, con el Coliseo al noroeste (Ajustes, Paso 3)', () => {
    // Metros aproximados alrededor del centro (x hacia el este, y hacia el norte).
    const m = (p: { lat: number; lon: number }) => ({ x: p.lon * 110200, y: p.lat * 110540 })
    const size = (id: string) => {
      const pts = data.referencePoints.find((r) => r.id === id)!.points!.map(m)
      const xs = pts.map((p) => p.x)
      const ys = pts.map((p) => p.y)
      return { w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys), c: m(data.referencePoints.find((r) => r.id === id)!) }
    }
    const stadium = size('estadio-mansiche')
    expect(stadium.h).toBeGreaterThan(180) // tribunas de norte a sur
    expect(stadium.w).toBeGreaterThan(100)
    const coliseo = size('coliseo-gran-chimu')
    expect(coliseo.c.x).toBeLessThan(stadium.c.x) // al oeste…
    expect(coliseo.c.y).toBeGreaterThan(stadium.c.y) // …y al norte
    // Casi toca la Av. España: su esquina más cercana está a menos de 120 m del borde del estadio.
    const espana = data.intersections.filter((n) => n.streets.includes('av-espana')).map((n) => m(n))
    const pts = data.referencePoints.find((r) => r.id === 'estadio-mansiche')!.points!.map(m)
    const gap = Math.min(...pts.flatMap((p) => espana.map((q) => Math.hypot(p.x - q.x, p.y - q.y))))
    expect(gap).toBeLessThan(120)
  })

  it('los restos de la muralla dicen que es de 1687 a 1690 y que no entran a las preguntas', () => {
    const info = referenceInfo('baluarte-herrera', data as ExploreData, model)!
    expect(info.sentences.join(' ')).toContain('entre 1687 y 1690')
    expect(info.sentences.at(-1)).toContain('no entra en las preguntas')
    for (const t of info.sentences) expect(t).not.toMatch(/\b(arriba|abajo|izquierda|derecha)\b/i)
  })

  it('ninguna pregunta ni panel de entrada usa un punto de referencia ni un lugar quitado', () => {
    const ctx: QuizContext = { data, model }
    const forbidden = [...REMOVED, 'Boulevard', 'El Virrey', 'Plaza Vea', 'Bomberos', 'APIAT', 'Zona Franca', 'Estadio', 'Baluarte']
    const refIds = new Set(data.referencePoints.map((r) => r.id))
    const levels: SessionLevel[] = ['facil', 'medio', 'dificil']
    for (let seed = 1; seed <= 12; seed++) {
      for (const level of levels) {
        for (const type of QUESTION_TYPES) for (const q of buildSession(ctx, seed * 31 + level.length, { type, level })) {
          const text = [q.prompt, ...(q.clues ?? []), q.explanation, JSON.stringify(q.body)].join(' ')
          for (const word of forbidden) expect(text, q.id).not.toContain(word)
          for (const id of q.about.landmarks) expect(refIds.has(id), q.id).toBe(false)
        }
      }
    }
    for (const pick of entryLandmarkPicks(data as ExploreData, model).values()) {
      for (const name of [pick.left, pick.right]) if (name) expect(forbidden.some((w) => name.includes(w)), name).toBe(false)
    }
  })
})
