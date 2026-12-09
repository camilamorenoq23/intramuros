import { describe, expect, it } from 'vitest'
import * as data from '../data/index.ts'
import { quizCtx } from './appModel.ts'
import { entranceSide, placeAddress, streetFromOsm, walkFromPlaza, walkText } from './placeCard.ts'

// Ficha de un lugar (Fase 5): dirección, "entre qué calles" y cómo llegar desde la Plaza de Armas.

describe('Dirección', () => {
  it('lleva las calles de OSM al nombre de la app, aunque vengan con errores de escritura', () => {
    const id = (raw: string) => streetFromOsm(raw, data.streets)?.id ?? null
    expect(id('Jirón Fransisco Pizarro')).toBe('pizarro')
    expect(id('Jirón Bolivar')).toBe('bolivar')
    expect(id('Jirón Almagro')).toBe('d-de-almagro')
    expect(id('Jirón Colon')).toBe('colon')
    expect(id('Avenida España')).toBe('av-espana')
    expect(id('Avenida Manuel Vera Enriquez')).toBe(null)
  })

  it('calle y número solo si vienen de OSM (addr:*) o los confirmó Camila', () => {
    expect(placeAddress(quizCtx, 'hospital-belen')).toEqual({ street: 'Jr. Bolívar 350', between: 'entre Bolognesi y D. de Almagro', also: [], source: 'osm' })
    expect(placeAddress(quizCtx, 'iglesia-santo-domingo')).toMatchObject({ street: 'Jr. Pizarro', source: 'osm' })
    // Confirmadas por Camila (OSM no trae addr:* en estas).
    expect(placeAddress(quizCtx, 'casa-de-la-emancipacion')).toEqual({ street: 'Jr. Pizarro 610', between: 'entre Gamarra y Junín', also: [], source: 'confirmada' })
    expect(placeAddress(quizCtx, 'teatro-san-juan')).toEqual({ street: 'Jr. Independencia 681', between: 'entre Gamarra y Junín', also: [], source: 'confirmada' })
    expect(placeAddress(quizCtx, 'galerias-minchola')).toMatchObject({ street: 'Jr. Bolívar 682', also: ['Jr. Junín 648'], source: 'confirmada' })
  })

  it('si no se sabe por dónde se entra, no adivina la calle: solo "entre X e Y"', () => {
    const palacio = placeAddress(quizCtx, 'palacio-iturregui')!
    expect(palacio.street).toBe(null)
    expect(palacio.source).toBe('manzana')
    expect(palacio.between).toMatch(/^entre /)
    for (const l of quizCtx.data.landmarks) {
      const a = placeAddress(quizCtx, l.id)
      if (a?.source === 'manzana') expect(a.street, l.id).toBe(null)
      if (a?.street && /\d/.test(a.street)) expect(a.source, l.id).not.toBe('manzana')
    }
  })

  it('"e" antes de I: entre Pizarro e Independencia', () => {
    expect(placeAddress(quizCtx, 'interbank')!.between).toBe('entre Pizarro e Independencia')
  })

  it('las plazas no tienen una sola calle', () => {
    expect(placeAddress(quizCtx, 'plaza-de-armas')).toBe(null)
    expect(placeAddress(quizCtx, 'plazuela-el-recreo')).toBe(null)
  })
})

describe('Cómo llegar desde la Plaza de Armas (a pie)', () => {
  it('frente a la plaza y en diagonal', () => {
    expect(walkText(quizCtx, 'catedral-de-trujillo')).toBe('Está frente a la Plaza de Armas.')
    expect(walkText(quizCtx, 'iglesia-la-merced')).toMatch(/diagonal/)
  })

  it('cuenta las cuadras por calle y dice hacia qué lado del óvalo', () => {
    expect(walkText(quizCtx, 'plazuela-el-recreo')).toBe('Desde la Plaza de Armas: 4 cuadras por Pizarro hacia el lado de El Recreo.')
    expect(walkText(quizCtx, 'iglesia-santa-ana')).toBe('Desde la Plaza de Armas: 1 cuadra y media por Orbegoso hacia el lado de Mansiche, hasta la puerta.')
  })

  it('si se sabe por dónde se entra, el camino termina en la puerta, por esa calle', () => {
    // Santo Domingo está en Jr. Pizarro (OSM): la ruta no debe ir por Independencia.
    const walk = walkFromPlaza(quizCtx, 'iglesia-santo-domingo')!
    expect(walk.toDoor).toBe(true)
    expect(walk.legs.map((l) => l.streetId)).toEqual(['pizarro'])
    expect(walkText(quizCtx, 'iglesia-santo-domingo')).toBe('Desde la Plaza de Armas: 1 cuadra y media por Pizarro hacia el lado de Larco, hasta la puerta.')
    // SUNAT da a la plaza por Orbegoso, pero su puerta está en Pizarro: media cuadra.
    expect(walkText(quizCtx, 'sunat')).toBe('Desde la Plaza de Armas: media cuadra por Pizarro hacia el lado de El Recreo, hasta la puerta.')
    for (const l of quizCtx.data.landmarks.filter((x) => x.category !== 'square' && x.category !== 'walk')) {
      const door = entranceSide(quizCtx, l.id)
      const w = walkFromPlaza(quizCtx, l.id)
      if (!door || !w || w.facesPlaza) continue
      expect(w.legs.at(-1)!.streetId, l.id).toBe(door.side.streetId)
      expect(door.side.corners, l.id).toContain(w.endCorner)
    }
  })

  it('todos los lugares con manzana tienen camino, y nunca más de 7 cuadras', () => {
    for (const l of quizCtx.model.landmarks.filter((x) => x.cornerIds.length && x.id !== 'plaza-de-armas')) {
      const walk = walkFromPlaza(quizCtx, l.id)
      expect(walk, l.id).not.toBe(null)
      expect(walk!.legs.reduce((s, x) => s + x.blocks, 0), l.id).toBeLessThanOrEqual(7)
    }
  })

  it('ningún texto usa arriba, abajo, izquierda o derecha', () => {
    for (const l of quizCtx.model.landmarks) expect(walkText(quizCtx, l.id) ?? '', l.id).not.toMatch(/arriba|abajo|izquierda|derecha/i)
  })
})

describe('Fotos (Fase 5, Paso A: todavía no se publica ninguna)', () => {
  it('ningún lugar ni punto de referencia trae foto en sus datos', () => {
    expect(data.landmarks.filter((l) => l.photo).map((l) => l.id)).toEqual([])
    expect((data.referencePoints ?? []).filter((r) => r.photo).map((r) => r.id)).toEqual([])
  })
})
