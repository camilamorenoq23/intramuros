import { describe, expect, it } from 'vitest'
import {
  doubts,
  entries,
  intersections,
  landmarks,
  segments,
  streets,
} from '../data/index.ts'
import dudasMarkdown from '../data/DUDAS.md?raw'
import { duplicateIds, imageDirection, isConnected } from './graph.ts'

// Pruebas que revisan que los datos del mapa sean coherentes entre sí.

const streetById = new Map(streets.map((s) => [s.id, s]))
const nodeById = new Map(intersections.map((n) => [n.id, n]))

describe('cuadras', () => {
  it('unen esquinas que existen y pertenecen a su calle', () => {
    for (const seg of segments) {
      expect(streetById.has(seg.streetId), `calle de ${seg.id}`).toBe(true)
      for (const end of [seg.from, seg.to]) {
        const node = nodeById.get(end)
        expect(node, `esquina ${end} de ${seg.id}`).toBeDefined()
        expect(node!.streets, `${end} debería incluir ${seg.streetId}`).toContain(seg.streetId)
      }
      expect(seg.from, `${seg.id} une una esquina consigo misma`).not.toBe(seg.to)
    }
  })

  it('cada calle que dice pasar por una esquina tiene una cuadra ahí', () => {
    for (const node of intersections) {
      for (const streetId of node.streets) {
        const touches = segments.some(
          (s) => s.streetId === streetId && (s.from === node.id || s.to === node.id),
        )
        expect(touches, `${streetId} en ${node.id}`).toBe(true)
      }
    }
  })
})

describe('esquinas y grafo', () => {
  it('toda esquina tiene al menos una cuadra', () => {
    const used = new Set(segments.flatMap((s) => [s.from, s.to]))
    const lonely = intersections.filter((n) => !used.has(n.id)).map((n) => n.id)
    expect(lonely).toEqual([])
  })

  it('el grafo está conectado', () => {
    expect(isConnected(intersections.map((n) => n.id), segments)).toBe(true)
  })
})

describe('sentidos', () => {
  it('en una calle de un solo sentido, todas sus cuadras van en la misma dirección', () => {
    const oneWayStreets = streets.filter((s) =>
      ['left', 'right', 'up', 'down'].includes(s.direction),
    )
    for (const street of oneWayStreets) {
      for (const seg of segments.filter((s) => s.streetId === street.id)) {
        if (seg.flow === 'twoway') {
          // Excepción permitida solo si está confirmada (no sale de la imagen).
          expect(seg.source, `${seg.id} es de doble sentido sin confirmación`).not.toBe('mapa')
          continue
        }
        expect(seg.flow, seg.id).toBe('oneway')
        const dir = imageDirection(nodeById.get(seg.from)!, nodeById.get(seg.to)!)
        expect(dir, `${seg.id} debería ir hacia ${street.direction}`).toBe(street.direction)
      }
    }
  })

  it('las calles de doble sentido solo tienen cuadras de doble sentido', () => {
    for (const street of streets.filter((s) => s.direction === 'twoway')) {
      for (const seg of segments.filter((s) => s.streetId === street.id)) {
        expect(seg.flow, seg.id).toBe('twoway')
      }
    }
  })

  it('Pizarro: baja (↓) en auto hasta Orbegoso y después es peatonal', () => {
    const pizarro = segments.filter((s) => s.streetId === 'pizarro')
    for (const seg of pizarro.filter((s) => s.flow === 'oneway')) {
      expect(imageDirection(nodeById.get(seg.from)!, nodeById.get(seg.to)!)).toBe('down')
    }
    const lastVehicular = pizarro.filter((s) => s.flow === 'oneway').at(-1)
    expect(lastVehicular?.to).toBe('orbegoso-pizarro')
    const pedestrian = pizarro.filter((s) => s.flow === 'pedestrian')
    expect(pedestrian[0]?.from).toBe('orbegoso-pizarro')
    expect(pedestrian.every((s) => s.flow === 'pedestrian')).toBe(true)
  })

  it('las calles transversales cruzan el Pizarro peatonal en auto', () => {
    for (const street of ['gamarra', 'junin', 'colon']) {
      const node = `${street}-pizarro`
      const touching = segments.filter(
        (s) => s.streetId === street && (s.from === node || s.to === node),
      )
      expect(touching.length, `${street} cruza Pizarro`).toBe(2)
      expect(touching.every((s) => s.flow === 'oneway')).toBe(true)
    }
  })
})

describe('lugares y entradas', () => {
  it('todo lugar apunta a calles que existen', () => {
    for (const lm of landmarks) {
      expect(lm.streets.length, lm.id).toBeGreaterThan(0)
      for (const streetId of lm.streets) {
        expect(streetById.has(streetId), `${lm.id} → ${streetId}`).toBe(true)
      }
    }
  })

  it('toda entrada nace en una esquina del anillo', () => {
    for (const entry of entries) {
      const node = nodeById.get(entry.intersectionId)
      expect(node, entry.id).toBeDefined()
      expect(node!.streets, entry.id).toContain('av-espana')
      if (entry.continuationOf) {
        expect(node!.streets, entry.id).toContain(entry.continuationOf)
      }
    }
  })
})

describe('ids', () => {
  it.each([
    ['calles', streets],
    ['esquinas', intersections],
    ['cuadras', segments],
    ['lugares', landmarks],
    ['entradas', entries],
    ['dudas', doubts],
  ] as const)('no hay ids repetidos en %s', (_name, items) => {
    expect(duplicateIds([...items])).toEqual([])
  })
})

describe('dudas', () => {
  it('apuntan a elementos que existen', () => {
    const segmentIds = new Set(segments.map((s) => s.id))
    const landmarkIds = new Set(landmarks.map((l) => l.id))
    for (const d of doubts) {
      d.streetIds?.forEach((id) => expect(streetById.has(id), `${d.id} → ${id}`).toBe(true))
      d.intersectionIds?.forEach((id) => expect(nodeById.has(id), `${d.id} → ${id}`).toBe(true))
      d.segmentIds?.forEach((id) => expect(segmentIds.has(id), `${d.id} → ${id}`).toBe(true))
      d.landmarkIds?.forEach((id) => expect(landmarkIds.has(id), `${d.id} → ${id}`).toBe(true))
    }
  })

  it('doubts.ts y DUDAS.md tienen las mismas dudas', () => {
    const inMarkdown = [...dudasMarkdown.matchAll(/^### ([A-Z]+\d+) ·/gm)].map((m) => m[1])
    expect(inMarkdown.sort()).toEqual(doubts.map((d) => d.id).sort())
  })
})

describe('Grupos de lugares', () => {
  it('los 47 lugares (Fase 4, Paso 3 y Ajustes, Paso 5) son "esenciales"', () => {
    expect(landmarks.length).toBe(47)
    expect(landmarks.every((l) => l.group === "essential")).toBe(true)
  })
})
