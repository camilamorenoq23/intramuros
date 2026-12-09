import { describe, expect, it } from 'vitest'
import { quizCtx } from './appModel.ts'
import { bearing, streetViewLink, streetViewSpot } from './streetView.ts'

// Botón "Ver en Street View" (Fase 5, Paso B): parado en la calle de la entrada, mirando a la fachada.

const corner = (id: string) => quizCtx.data.intersections.find((i) => i.id === id)!
const angle = (a: number, b: number) => Math.min(Math.abs(a - b) % 360, 360 - (Math.abs(a - b) % 360))

describe('Street View', () => {
  it('todas las fichas (lugares y puntos de referencia) tienen su enlace público, sin clave', () => {
    for (const p of [...quizCtx.data.landmarks, ...(quizCtx.data.referencePoints ?? [])]) {
      const url = streetViewLink(quizCtx, p.id)
      expect(url, p.id).toMatch(/^https:\/\/www\.google\.com\/maps\/@\?api=1&map_action=pano&viewpoint=-?\d+\.\d{6},-?\d+\.\d{6}&heading=\d{1,3}$/)
      expect(url, p.id).not.toMatch(/key=/)
    }
  })

  it('Santo Domingo: parado en Jr. Pizarro (su puerta) y mirando de frente a la fachada', () => {
    const spot = streetViewSpot(quizCtx, 'iglesia-santo-domingo')!
    expect(spot.how).toBe('puerta')
    // El punto está sobre la cuadra de Pizarro entre Bolognesi y A. Ugarte.
    const pizarro = quizCtx.data.intersections.filter((i) => i.streets.includes('pizarro') && (i.streets.includes('bolognesi') || i.streets.includes('a-ugarte')))
    expect(pizarro).toHaveLength(2)
    const along = bearing(corner(pizarro[0].id), corner(pizarro[1].id))
    // Mira perpendicular a la calle (90°)...
    expect(Math.abs(angle(spot.heading, along) - 90)).toBeLessThan(1)
    // ...hacia el lado de la iglesia, no hacia la vereda de enfrente.
    const church = quizCtx.data.landmarks.find((l) => l.id === 'iglesia-santo-domingo')!
    expect(angle(spot.heading, bearing(spot, church))).toBeLessThan(90)
  })

  it('un punto de referencia afuera del óvalo mira hacia el lugar desde la calle más cercana', () => {
    const spot = streetViewSpot(quizCtx, 'estadio-mansiche')!
    const stadium = quizCtx.data.referencePoints!.find((r) => r.id === 'estadio-mansiche')!
    expect(spot.how).toBe('calle-cercana')
    expect(angle(spot.heading, bearing(spot, stadium))).toBeLessThan(1)
  })
})
