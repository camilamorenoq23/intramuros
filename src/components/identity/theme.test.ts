/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { MAP_STYLE } from '../mapStyle.ts'
import { contrast, contrastPairs, cssName, THEME_COLORS } from './theme.ts'

// La identidad "Ciudad amurallada" tiene que ser accesible: cada pareja de colores que
// lleva texto o una forma importante del mapa cumple su contraste mínimo (regla WCAG).

describe('Identidad visual: contraste accesible', () => {
  for (const p of contrastPairs(MAP_STYLE)) {
    it(p.what, () => {
      expect(contrast(p.fg, p.bg), `${p.fg} sobre ${p.bg}`).toBeGreaterThanOrEqual(p.min)
    })
  }

  it('la cuenta del contraste es la de WCAG', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5)
    expect(contrast('#777777', '#777777')).toBeCloseTo(1, 5)
  })
})

describe('Identidad visual: los colores de Tailwind son los mismos del tema', () => {
  // (Se lee el archivo tal cual: las pruebas no procesan el CSS.)
  const css = readFileSync(new URL('../../index.css', import.meta.url), 'utf-8')
  for (const [key, hex] of Object.entries(THEME_COLORS)) {
    it(`--color-${cssName(key)}`, () => {
      const m = css.match(new RegExp(`--color-${cssName(key)}:\\s*(#[0-9a-fA-F]{6})`))
      expect(m?.[1]?.toLowerCase(), `index.css no tiene --color-${cssName(key)}`).toBe(hex)
    })
  }
})
