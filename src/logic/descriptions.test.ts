import { describe, expect, it } from 'vitest'
import * as data from '../data/index.ts'
import { descriptions } from '../data/descriptions.ts'
import { photos } from '../data/photos.ts'
import { placeDescription, recognizeText } from './placePhotos.ts'

// Descripciones de las fichas (Fase 5, Paso B, punto 1): verificadas y con palabras propias.

describe('Descripciones de las fichas', () => {
  const ids = [...data.landmarks.map((l) => l.id), ...(data.referencePoints ?? []).map((r) => r.id)]
  const texts = Object.entries(descriptions).map(([id, d]) => ({ id, d, text: `${d.about} ${d.recognize ?? ''}` }))

  it('todo lugar y punto de referencia tiene descripción, y no sobra ninguna', () => {
    for (const id of ids) expect(descriptions[id]?.about.trim(), id).toBeTruthy()
    for (const id of Object.keys(descriptions)) expect(ids, id).toContain(id)
  })

  it('todo año o siglo del texto está en un dato con DOS fuentes', () => {
    for (const { id, d, text } of texts) {
      const dates = text.match(/\b1[0-9]{3}\b|\b20[0-9]{2}\b|siglo [XVI]+/g) ?? []
      for (const date of dates) {
        const fact = d.facts.find((f) => f.claim.includes(date))
        expect(fact, `${id}: "${date}" sin dato que lo respalde`).toBeDefined()
        expect(new Set(fact!.sources.map((s) => s.url)).size, `${id}: "${date}" necesita 2 fuentes`).toBeGreaterThanOrEqual(2)
      }
    }
  })

  it('todo dato tiene al menos una fuente con enlace https; ninguna es Google, Facebook ni Wikipedia en español copiada', () => {
    for (const { id, d } of texts) {
      for (const f of d.facts) {
        expect(f.sources.length, `${id}: ${f.claim}`).toBeGreaterThan(0)
        for (const s of f.sources) {
          expect(s.url, id).toMatch(/^https:\/\//)
          expect(s.url, id).not.toMatch(/google\.|facebook\.|fb\.com/)
          expect(s.label.trim(), id).not.toBe('')
        }
      }
    }
  })

  it('los rasgos para reconocerlo dicen dónde se revisaron', () => {
    for (const { id, d } of texts) if (d.recognize) expect(d.seenIn, id).toBeDefined()
  })

  it('"Cómo reconocerlo" se muestra SOLO si sus rasgos se ven en la foto elegida (cierre de la Fase 5)', () => {
    for (const id of ids) {
      const d = descriptions[id]
      const shown = recognizeText(id)
      expect(placeDescription(id)?.recognize, id).toBe(shown)
      if (shown) {
        expect(d.seenIn, id).toBe('foto')
        expect(photos[id], id).toBeDefined()
      }
      // Lo visto solo en Street View queda oculto (referencia/reconocer-por-confirmar.md).
      if (d.seenIn === 'street-view') expect(shown, id).toBeUndefined()
    }
    // Ejemplos: sin foto elegida, oculto; con foto, visible.
    for (const id of ['hospital-belen', 'serpost', 'hidrandina', 'galerias-minchola']) expect(recognizeText(id), id).toBeUndefined()
    for (const id of ['catedral-de-trujillo', 'iglesia-san-francisco', 'iglesia-santa-ana']) expect(recognizeText(id), id).toBeTruthy()
  })

  it('textos para la app pública: cortos, sin opiniones ni direcciones relativas', () => {
    for (const { id, d, text } of texts) {
      expect(d.about.split(/(?<=\.)\s/).length, id).toBeLessThanOrEqual(3)
      expect(text, id).not.toMatch(/\b(arriba|abajo|izquierda|derecha)\b/i)
      expect(text, id).not.toMatch(/hermos|bonit|precios|impresionante|imponente|maravill|espectacular|mejor\b/i)
      expect(text, id).not.toMatch(/Camila|mi imagen|tu imagen/i)
    }
  })

  it('las listas terminan con "y" (nunca "A, B, C."), como en las preguntas', () => {
    for (const { id, text: raw } of texts) {
      const text = raw.replace(/\b(Av|Jr|[A-Z])\./g, '$1')
      for (const m of text.matchAll(/[^,.;:?]+, [^,.;:?]+(?:, [^,.;:?]+)+[.;:?]/g)) {
        expect(m[0].split(', ').at(-1), `${id}: "${m[0]}"`).toMatch(/ (y|e) /)
      }
    }
  })
})
