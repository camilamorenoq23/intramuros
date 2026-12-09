// Descarga las FOTOS PRESELECCIONADAS (scripts/photo-picks.ts) para las fichas (Fase 5, Paso B).
// Uso: npm run fotos:descargar   (después de commons-photos.ts y openverse-photos.ts)
//
// Para cada foto elegida:
// 1. Toma su autor, licencia y enlace de referencia/fotos/candidatas.json (Commons) o
//    referencia/fotos/flickr.json (Flickr). En Flickr, además, abre su página y comprueba que la
//    licencia siga siendo la misma (si cambió, no la usa).
// 2. La descarga, la achica a 800 px de ancho y la guarda como WebP (formato liviano) en
//    public/fotos/<id>.webp. La conversión la hace Edge sin ventana (un <canvas>): no hace falta
//    instalar nada, y de paso se borran todos los datos internos del archivo (EXIF).
// 3. Escribe src/data/photos.ts con la ruta, el crédito (autor, licencia y enlace) y el encuadre
//    (focus / fit de photo-picks.ts). Conserva las fotos propias de Camila (las agrega
//    `npm run fotos:propias`). Si la foto elegida es la misma que ya estaba descargada, no se
//    vuelve a bajar: solo se actualizan el crédito y el encuadre.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import type { PlacePhoto } from '../src/data/types.ts'
import { openEdge, wait, type Edge } from './edge.ts'
import { photoPicks } from './photo-picks.ts'

const ROOT = new URL('../', import.meta.url)
const UA = 'intramuros-scripts/1.0'
const OUT_DIR = new URL('public/fotos/', ROOT)
const DATA = new URL('src/data/photos.ts', ROOT)
export const MAX_WIDTH = 800

/** Lee las fotos ya registradas (para no perder las propias). */
export async function readPhotos(): Promise<Record<string, PlacePhoto>> {
  if (!existsSync(DATA)) return {}
  const mod = await import(`${DATA.href}?t=${Date.now()}`)
  return { ...mod.photos }
}

/** Escribe src/data/photos.ts (ordenado por id). */
export function writePhotos(photos: Record<string, PlacePhoto>) {
  const ids = Object.keys(photos).sort()
  const body = ids.map((id) => `  ${JSON.stringify(id)}: ${JSON.stringify(photos[id])},`).join('\n')
  writeFileSync(DATA, `import type { PlacePhoto } from './types.ts'

// Fotos de las fichas (Fase 5, Paso B): copia local de 800 px en public/fotos/ y su crédito.
// Archivo GENERADO por scripts/photos-download.ts (fotos elegidas de Wikimedia Commons y Flickr) y
// scripts/own-photos.ts (fotos propias de Camila): no editar a mano. Una prueba revisa que toda foto
// tenga autor, licencia libre y enlace (src/logic/placePhotos.test.ts).

export const photos: Record<string, PlacePhoto> = {
${body}
}
`)
}

/** Achica una imagen a MAX_WIDTH px de ancho y la vuelve WebP, en Edge. Devuelve los bytes y el tamaño. */
export async function toWebp(edge: Edge, bytes: Buffer, mime = 'image/jpeg', quality = 0.8): Promise<{ data: Buffer; width: number; height: number }> {
  const src = `data:${mime};base64,${bytes.toString('base64')}`
  const r = await edge.evaluate<{ url: string; width: number; height: number }>(`(async () => {
    const img = new Image()
    img.src = ${JSON.stringify(src)}
    await img.decode()
    const scale = Math.min(1, ${MAX_WIDTH} / img.naturalWidth)
    const c = document.createElement('canvas')
    c.width = Math.round(img.naturalWidth * scale)
    c.height = Math.round(img.naturalHeight * scale)
    const g = c.getContext('2d')
    g.imageSmoothingQuality = 'high'
    g.drawImage(img, 0, 0, c.width, c.height)
    return { url: c.toDataURL('image/webp', ${quality}), width: c.width, height: c.height }
  })()`)
  if (!r.url.startsWith('data:image/webp')) throw new Error('Edge no pudo crear el WebP')
  return { data: Buffer.from(r.url.split(',')[1], 'base64'), width: r.width, height: r.height }
}

async function download(url: string): Promise<Buffer> {
  for (let attempt = 1; attempt <= 5; attempt++) {
    const res = await fetch(url, { headers: { 'User-Agent': UA } })
    if (res.ok) return Buffer.from(await res.arrayBuffer())
    const retryAfter = Number(res.headers.get('retry-after')) || 0
    console.log(`   (${res.status}; espero ${Math.max(retryAfter, 15 * attempt)} s)`)
    await wait(Math.max(retryAfter, 15 * attempt) * 1000)
  }
  throw new Error(`No se pudo descargar ${url}`)
}

/** ¿La página de Flickr sigue mostrando la misma licencia? ("by-sa/2.0" en el enlace a Creative Commons). */
async function flickrLicenseOk(page: string, licenseUrl: string): Promise<boolean> {
  const html = await (await fetch(page, { headers: { 'User-Agent': `Mozilla/5.0 (compatible; ${UA})` } })).text()
  const wanted = licenseUrl.match(/(licenses\/[a-z-]+\/[\d.]+|publicdomain\/zero\/[\d.]+)/)?.[1]
  return !!wanted && html.includes(wanted)
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}` || process.argv[1].endsWith('photos-download.ts')) {
  const commons = JSON.parse(readFileSync(new URL('referencia/fotos/candidatas.json', ROOT), 'utf8')) as { place: { id: string }; photos: any[] }[]
  const flickr = JSON.parse(readFileSync(new URL('referencia/fotos/flickr.json', ROOT), 'utf8')) as Record<string, any[]>
  mkdirSync(OUT_DIR, { recursive: true })
  const photos = await readPhotos()
  const before = { ...photos }
  // Las elegidas antes (no propias) se vuelven a armar desde la lista.
  for (const id of Object.keys(photos)) if (photos[id].provider !== 'propia') delete photos[id]
  const framing = (pick: (typeof photoPicks)[number]) => ({
    ...(pick.focus ? { focusX: pick.focus[0], focusY: pick.focus[1] } : {}),
    ...(pick.fit ? { fit: pick.fit } : {}),
  })
  const edge = await openEdge({ port: 9335 })
  let total = 0
  try {
    for (const pick of photoPicks) {
      if (photos[pick.id]?.provider === 'propia') {
        console.log(`   = ${pick.id}: tiene foto propia (se queda esa)`)
        continue
      }
      let photo: Omit<PlacePhoto, 'url' | 'width' | 'height'>
      let from: string
      if (pick.provider === 'commons') {
        const c = commons.find((e) => e.place.id === pick.id)?.photos.find((p) => p.file === pick.ref)
        if (!c) throw new Error(`${pick.id}: no está entre las candidatas de Commons (${pick.ref})`)
        photo = { author: c.author, license: c.license, licenseUrl: c.licenseUrl, source: c.page, provider: 'commons' }
        from = c.url800
      } else {
        const f = flickr[pick.id]?.find((p) => p.page === pick.ref)
        if (!f) throw new Error(`${pick.id}: no está entre las candidatas de Flickr (${pick.ref})`)
        if (!(await flickrLicenseOk(f.page, f.licenseUrl))) {
          console.log(`   ✗ ${pick.id}: la licencia en Flickr ya no es ${f.license}; no se usa`)
          continue
        }
        photo = { author: f.author, license: f.license, licenseUrl: f.licenseUrl, source: f.page, provider: 'flickr' }
        from = f.url
      }
      const old = before[pick.id]
      if (old?.source === photo.source && old.width && existsSync(new URL(`${pick.id}.webp`, OUT_DIR))) {
        photos[pick.id] = { url: old.url, ...photo, width: old.width, height: old.height, ...framing(pick) }
        console.log(`   = ${pick.id}: misma foto (solo crédito y encuadre)`)
        continue
      }
      const bytes = await download(from)
      const webp = await toWebp(edge, bytes)
      writeFileSync(new URL(`${pick.id}.webp`, OUT_DIR), webp.data)
      photos[pick.id] = { url: `/fotos/${pick.id}.webp`, ...photo, width: webp.width, height: webp.height, ...framing(pick) }
      total += webp.data.length
      console.log(`   ✓ ${pick.id}: ${webp.width}×${webp.height}, ${Math.round(webp.data.length / 1024)} KB · ${photo.author} · ${photo.license}`)
      await wait(1000)
    }
  } finally {
    edge.close()
  }
  writePhotos(photos)
  console.log(`\nListo: ${Object.keys(photos).length} fotos en src/data/photos.ts (${Math.round(total / 1024)} KB descargados ahora).`)
}
