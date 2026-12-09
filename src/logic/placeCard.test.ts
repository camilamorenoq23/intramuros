import { describe, expect, it } from 'vitest'
import * as data from '../data/index.ts'
import { quizCtx } from './appModel.ts'
import { doorsText, entranceSide, placeAddress, placeDoors, streetFromOsm, walkFromPlaza, walkText } from './placeCard.ts'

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
    expect(placeAddress(quizCtx, 'hospital-belen')).toMatchObject({ street: 'Jr. Bolívar 350', between: 'entre Bolognesi y D. de Almagro', also: [], source: 'osm' })
    expect(placeAddress(quizCtx, 'iglesia-santo-domingo')).toMatchObject({ street: 'Jr. Pizarro', source: 'confirmada' })
    // Confirmadas por Camila (OSM no trae addr:* en estas).
    expect(placeAddress(quizCtx, 'casa-de-la-emancipacion')).toMatchObject({ street: 'Jr. Pizarro 610', between: 'entre Gamarra y Junín', also: [], source: 'confirmada' })
    expect(placeAddress(quizCtx, 'teatro-san-juan')).toMatchObject({ street: 'Jr. Independencia 681', between: 'entre Gamarra y Junín', also: [], source: 'confirmada' })
    expect(placeAddress(quizCtx, 'galerias-minchola')).toMatchObject({ street: 'Jr. Bolívar 682', also: ['Jr. Junín 648'], source: 'confirmada' })
  })

  it('lugares con más de una puerta (confirmados por Camila)', () => {
    // Santo Domingo: la habitual a Pizarro y otra a Bolognesi.
    expect(doorsText(placeAddress(quizCtx, 'iglesia-santo-domingo'))).toBe('Entrada principal: Jr. Pizarro · también por Jr. Bolognesi')
    // San Agustín: la principal da a Bolívar (no a Orbegoso, como dice OSM) y va sin número (una sola fuente).
    expect(placeAddress(quizCtx, 'iglesia-san-agustin')).toMatchObject({ street: 'Jr. Bolívar', source: 'confirmada' })
    expect(placeDoors(quizCtx, 'iglesia-san-agustin').map((d) => d.side.streetId)).toEqual(['bolivar'])
    // San Francisco: dos puertas principales; "Colón 744" no aparece.
    expect(doorsText(placeAddress(quizCtx, 'iglesia-san-francisco'))).toBe('Entradas principales: Jr. Gamarra y Jr. Independencia')
    expect(JSON.stringify(placeAddress(quizCtx, 'iglesia-san-francisco'))).not.toMatch(/Colón|744/)
    // Con una sola puerta no hay texto de puertas.
    expect(doorsText(placeAddress(quizCtx, 'casa-de-la-emancipacion'))).toBe(null)
  })

  it('si no se sabe por dónde se entra, no adivina la calle: solo "entre X e Y"', () => {
    // (El Palacio Iturregui era el ejemplo hasta el cierre de la Fase 6, cuando Camila confirmó su puerta.)
    const museo = placeAddress(quizCtx, 'museo-del-juguete')!
    expect(museo.street).toBe(null)
    expect(museo.source).toBe('manzana')
    expect(museo.between).toMatch(/^entre /)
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
    expect(walkText(quizCtx, 'bcp')).toMatch(/diagonal/)
    // La Merced está en diagonal, pero su puerta (confirmada) da a Pizarro: se llega hasta ella.
    expect(walkText(quizCtx, 'iglesia-la-merced')).toBe('Desde la Plaza de Armas: media cuadra por Pizarro hacia el lado de El Recreo, hasta la puerta.')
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
      const w = walkFromPlaza(quizCtx, l.id)
      if (!entranceSide(quizCtx, l.id) || !w || w.facesPlaza) continue
      expect(w.door, l.id).not.toBe(null)
      expect(w.legs.at(-1)!.streetId, l.id).toBe(w.door!.side.streetId)
      expect(w.door!.side.corners, l.id).toContain(w.endCorner)
    }
  })

  it('con varias puertas, "Cómo llegar" termina en la más cercana al punto de partida', () => {
    // Santo Domingo desde la plaza: por Pizarro. Desde Bolognesi con Ayacucho: por Bolognesi.
    expect(walkFromPlaza(quizCtx, 'iglesia-santo-domingo')!.door!.side.streetId).toBe('pizarro')
    const fromBolognesi = walkFromPlaza(quizCtx, 'iglesia-santo-domingo', ['bolognesi-ayacucho'])!
    expect(fromBolognesi.door!.side.streetId).toBe('bolognesi')
    expect(fromBolognesi.legs.map((l) => l.streetId)).toEqual(['bolognesi'])
    // San Agustín: siempre a Bolívar, aunque se llegue por Orbegoso.
    expect(walkFromPlaza(quizCtx, 'iglesia-san-agustin')!.legs.at(-1)!.streetId).toBe('bolivar')
    expect(walkFromPlaza(quizCtx, 'iglesia-san-agustin', ['orbegoso-ayacucho'])!.legs.at(-1)!.streetId).toBe('bolivar')
    // San Francisco: desde Gamarra con San Martín llega a la puerta de Gamarra; desde Junín con Independencia, a la de Independencia.
    expect(walkFromPlaza(quizCtx, 'iglesia-san-francisco', ['gamarra-zepita'])!.door!.side.streetId).toBe('gamarra')
    expect(walkFromPlaza(quizCtx, 'iglesia-san-francisco', ['junin-pizarro'])!.door!.side.streetId).toBe('independencia')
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
