import { describe, expect, it } from 'vitest'
import { MAP_STYLE } from '../mapStyle.ts'
import { contrast, contrastPairs, DIRECTIONS } from './directions.ts'

// Las 3 direcciones de identidad tienen que ser accesibles: cada pareja de colores
// que lleva texto o forma importante cumple su contraste mínimo (regla WCAG).

describe('Identidad visual: contraste accesible', () => {
  for (const d of DIRECTIONS) {
    it(`${d.letter} · ${d.name}`, () => {
      for (const p of contrastPairs(d)) {
        expect(contrast(p.fg, p.bg), `${d.name}: ${p.what} (${p.fg} sobre ${p.bg})`).toBeGreaterThanOrEqual(p.min)
      }
    })
  }

  it('la paleta de cada dirección solo usa colores que el mapa conoce', () => {
    for (const d of DIRECTIONS) for (const key of Object.keys(d.map)) expect(Object.keys(MAP_STYLE), `${d.name}: ${key}`).toContain(key)
  })

  it('la cuenta del contraste es la de WCAG', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5)
    expect(contrast('#777777', '#777777')).toBeCloseTo(1, 5)
  })
})
