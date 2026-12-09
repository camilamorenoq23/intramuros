import { describe, expect, it } from 'vitest'
import * as data from '../data/index.ts'
import { accessInfo } from './accesses.ts'
import { buildCityMap, dist, pointInPolygon } from './cityMap.ts'
import { perspectiveLabel, perspectiveRotation, rotationText } from './perspective.ts'

// Accesos a la Av. España (Fase 4, Paso 2): vías de afuera que llegan a ella sin seguir de
// frente hacia el centro (en forma de T). Desde los Ajustes de la Fase 4, Jr. Atahualpa y
// Jr. Francisco de Zela son portadas (siguen de frente en Gamarra y en Junín).

const model = buildCityMap({ ...data, areas: data.mapAreas })
const info = (id: string) => accessInfo(id, data, model)!

describe('Accesos a la Av. España: datos (de OpenStreetMap)', () => {
  it('las 14 portadas (las de la tabla de referencia/portadas-tabla.md)', () => {
    expect(data.entries.map((e) => e.id).sort()).toEqual([
      'av-agricultura', 'av-el-ejercito', 'av-huayna-capac', 'av-larco', 'av-mansiche', 'av-miraflores', 'av-pedro-muniz',
      'av-peru', 'av-tupac-yupanqui', 'av-vera-enriquez', 'jr-atahualpa', 'jr-francisco-de-zela', 'jr-salaverry', 'jr-union',
    ])
    // Jerarquía de nombres (pulido final): 7 principales, 7 secundarias.
    expect(data.entries.filter((e) => e.rank === 'major').map((e) => e.id).sort()).toEqual([
      'av-el-ejercito', 'av-larco', 'av-mansiche', 'av-miraflores', 'av-pedro-muniz', 'av-peru', 'av-vera-enriquez',
    ])
  })

  // La Av. Moche es acceso desde los Ajustes 2: Camila confirmó en el terreno que no sigue de frente en D. de Almagro.
  it('son 5, cada uno en su propio punto (ninguno comparte lugar con otro)', () => {
    expect(data.accesses.map((a) => a.id).sort()).toEqual(['av-28-de-julio', 'av-29-de-diciembre', 'av-jose-maria-eguren', 'av-juan-pablo-ii', 'av-moche'])
    // Ningún acceso es a la vez portada.
    expect(data.accesses.some((a) => data.entries.some((e) => e.id === a.id))).toBe(false)
    const pts = model.accesses.map((a) => a.from)
    pts.forEach((p, i) => pts.slice(i + 1).forEach((q) => expect(dist(p, q)).toBeGreaterThan(40)))
  })

  it('cada uno sale hacia afuera del óvalo (28 de Julio no entra a la Av. España: solo sale de ella)', () => {
    for (const a of model.accesses) expect(pointInPolygon(a.to, model.ovalExtent), a.id).toBe(false)
    expect(data.accesses.find((a) => a.id === 'av-28-de-julio')!.flow).toBe('leave')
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

  it('Av. Juan Pablo II: llega a la misma esquina que la Av. Pedro Muñiz, pero en T', () => {
    const s = info('av-juan-pablo-ii').sentences.join(' ')
    expect(s).toContain('en la esquina con Bolognesi, del lado de Mansiche')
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
