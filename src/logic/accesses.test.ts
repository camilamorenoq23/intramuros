import { describe, expect, it } from 'vitest'
import * as data from '../data/index.ts'
import { accessInfo } from './accesses.ts'
import { buildCityMap, dist, pointInPolygon } from './cityMap.ts'
import { perspectiveLabel, perspectiveRotation, rotationText } from './perspective.ts'

// Accesos a la Av. España (Fase 4, Paso 2): vías de afuera que llegan a ella sin ser portadas.

const model = buildCityMap({ ...data, areas: data.mapAreas })
const info = (id: string) => accessInfo(id, data, model)!

describe('Accesos a la Av. España: datos (de OpenStreetMap)', () => {
  it('las 8 portadas no cambian', () => {
    expect(data.entries.map((e) => e.id).sort()).toEqual(
      ['av-el-ejercito', 'av-larco', 'av-mansiche', 'av-miraflores', 'av-moche', 'av-peru', 'av-vera-enriquez', 'jr-union'],
    )
  })

  it('son 6, cada uno en su propio punto (ninguno comparte lugar con otro)', () => {
    expect(data.accesses.map((a) => a.id).sort()).toEqual(
      ['av-28-de-julio', 'av-29-de-diciembre', 'av-jose-maria-eguren', 'av-juan-pablo-ii', 'jr-atahualpa', 'jr-francisco-de-zela'],
    )
    const pts = model.accesses.map((a) => a.from)
    pts.forEach((p, i) => pts.slice(i + 1).forEach((q) => expect(dist(p, q)).toBeGreaterThan(40)))
  })

  it('cada uno sale hacia afuera del óvalo (Atahualpa queda fuera; 28 de Julio no entra)', () => {
    for (const a of model.accesses) expect(pointInPolygon(a.to, model.ovalExtent), a.id).toBe(false)
    expect(data.accesses.find((a) => a.id === 'av-28-de-julio')!.flow).toBe('leave')
    expect(data.accesses.find((a) => a.id === 'jr-atahualpa')!.flow).toBe('leave')
    expect(data.accesses.find((a) => a.id === 'jr-francisco-de-zela')!.flow).toBe('arrive')
  })

  it('sus esquinas vecinas existen y son de la Av. España', () => {
    const ids = new Set(data.intersections.filter((i) => i.streets.includes('av-espana')).map((i) => i.id))
    for (const a of data.accesses) {
      for (const c of [...a.between, ...(a.atCorner ? [a.atCorner] : [])]) expect(ids.has(c), `${a.id}: ${c}`).toBe(true)
      expect(a.source).toBe('osm')
    }
  })
})

describe('Accesos a la Av. España: lo que dice el panel', () => {
  it('Av. 28 de Julio: entre Pizarro y Bolívar, del lado de Larco; solo sale', () => {
    const s = info('av-28-de-julio').sentences
    expect(s[0]).toBe('Llegas a la Av. España entre Pizarro y Bolívar, del lado de Larco.')
    expect(info('av-28-de-julio').nearest[0].name).toBe('Bolívar')
    expect(s.join(' ')).toContain('sale de la Av. España')
    expect(s.join(' ')).toContain('La portada más cercana es Av. Larco')
  })

  it('Jr. Francisco de Zela: llega a la esquina con Junín y por ahí se sigue hacia el centro', () => {
    const s = info('jr-francisco-de-zela').sentences.join(' ')
    expect(s).toContain('en la esquina con Junín, del lado de Moche')
    expect(s).toContain('Junín (en la misma esquina)')
    expect(s).toContain('En esa misma esquina empieza Junín')
  })

  it('Av. José María Eguren: entre Estete y Ayacucho, de doble sentido', () => {
    const s = info('av-jose-maria-eguren').sentences.join(' ')
    expect(s).toContain('entre Estete y Ayacucho')
    expect(s).toContain('doble sentido')
  })

  it('ningún texto dice arriba, abajo, izquierda ni derecha', () => {
    for (const a of data.accesses) {
      expect(info(a.id).sentences.join(' '), a.id).not.toMatch(/\b(arriba|abajo|izquierda|derecha)\b/i)
    }
  })
})

describe('Accesos a la Av. España como perspectiva', () => {
  it('se puede mirar el mapa llegando por un acceso', () => {
    const id = 'entry:av-juan-pablo-ii' as const
    const rot = perspectiveRotation(id, model)
    expect(rot).not.toBe(0)
    expect(perspectiveLabel(id, data.entries, data.accesses)).toBe('Acceso Av. Juan Pablo II')
    expect(rotationText(rot, model, [...data.entries, ...data.accesses])).toBe('Como si llegaras por Av. Juan Pablo II')
  })
})
