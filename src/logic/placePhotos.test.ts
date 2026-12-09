import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import * as data from '../data/index.ts'
import { photos } from '../data/photos.ts'
import { FREE_LICENSE } from './placePhotos.ts'

// Fotos de las fichas (Fase 5, Paso B): toda foto tiene sus créditos y su copia local liviana.

describe('Fotos de las fichas', () => {
  const ids = new Set([...data.landmarks.map((l) => l.id), ...(data.referencePoints ?? []).map((r) => r.id)])

  it('toda foto tiene autor, licencia libre y enlace a su página (o es propia, con su autora)', () => {
    expect(Object.keys(photos).length).toBeGreaterThan(0)
    for (const [id, p] of Object.entries(photos)) {
      expect(p.author.trim(), id).not.toBe('')
      if (p.provider === 'propia') {
        expect(p.author, id).toBe('Camila Moreno')
        continue
      }
      expect(p.license, id).toMatch(FREE_LICENSE)
      expect(p.license, id).not.toMatch(/\b(NC|ND)\b/)
      expect(p.licenseUrl, id).toMatch(/^https?:\/\/creativecommons\.org\//)
      expect(p.source, id).toMatch(p.provider === 'commons' ? /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/ : /^https:\/\/www\.flickr\.com\/photos\//)
    }
  })

  it('cada foto es de un lugar o punto de referencia que existe, con su copia local de 800 px', () => {
    for (const [id, p] of Object.entries(photos)) {
      expect(ids.has(id), id).toBe(true)
      expect(p.url, id).toBe(`/fotos/${id}.webp`)
      expect(existsSync(new URL(`../../public${p.url}`, import.meta.url)), id).toBe(true)
      expect(p.width, id).toBeLessThanOrEqual(800)
    }
  })

  it('nunca de Google Maps, Google Imágenes, Facebook ni blogs', () => {
    for (const [id, p] of Object.entries(photos)) expect(`${p.source ?? ''} ${p.url}`, id).not.toMatch(/google|facebook|fbcdn|blogspot|wordpress\.com/i)
  })
})
