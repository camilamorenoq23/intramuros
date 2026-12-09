import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import * as data from '../data/index.ts'
import { photos } from '../data/photos.ts'
import { FREE_LICENSE, FRAME_TALLEST, FRAME_WIDEST, PHOTO_IN_DOUBT, photoFrame, visibleShare } from './placePhotos.ts'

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

  it('encuadre: el punto de enfoque está dentro de la foto y el marco va de 4:3 a 16:9', () => {
    for (const [id, p] of Object.entries(photos)) {
      for (const v of [p.focusX, p.focusY]) if (v !== undefined) expect(v >= 0 && v <= 100, id).toBe(true)
      const { aspect } = photoFrame(p)
      expect(aspect >= FRAME_TALLEST - 1e-9 && aspect <= FRAME_WIDEST + 1e-9, id).toBe(true)
      // Ninguna foto pierde más de un cuarto en pantalla (si no, se muestra entera con fit 'contain').
      expect(visibleShare(p), id).toBeGreaterThanOrEqual(0.75)
    }
  })

  it('las fachadas que se recortaban se ven completas (cierre de la Fase 5)', () => {
    // Fotos de 4:3: el marco es de 4:3, así que se ven enteras (antes, en 16:9, perdían la torre o la puerta).
    for (const id of ['iglesia-santa-clara', 'casa-ganoza-chopitea', 'iglesia-santa-ana']) expect(visibleShare(photos[id]), id).toBeGreaterThan(0.98)
    // El Teatro Municipal es vertical: se ve entero, con bordes.
    expect(photoFrame(photos['teatro-municipal']).fit).toBe('contain')
  })

  it('las fotos confirmadas por Camila (San Francisco y el Paraninfo) entran a "Reconócelo"', () => {
    for (const id of ['iglesia-san-francisco', 'paraninfo-unt']) {
      expect(photos[id], id).toBeDefined()
      expect(PHOTO_IN_DOUBT.has(id), id).toBe(false)
    }
  })

  it('nunca de Google Maps, Google Imágenes, Facebook ni blogs', () => {
    for (const [id, p] of Object.entries(photos)) expect(`${p.source ?? ''} ${p.url}`, id).not.toMatch(/google|facebook|fbcdn|blogspot|wordpress\.com/i)
  })
})
