// Fotos PROPIAS para las fichas (Fase 5, Paso B, punto 7).
// Uso: npm run fotos:propias
//
// 1. Pon cada foto en referencia/fotos-propias/<id>.jpg (el <id> del lugar; la lista con el
//    nombre exacto de cada archivo está en referencia/fotos-por-tomar.md). También sirve .jpeg o .png.
// 2. El script la achica a 800 px de ancho y la guarda como WebP en public/fotos/<id>.webp.
//    Al pasarla por un <canvas> de Edge se pierden TODOS los datos internos del celular: ubicación
//    (GPS), fecha, modelo del teléfono, etc. (EXIF y XMP). Después revisa el archivo nuevo, pedazo por
//    pedazo, y si encuentra algo que no sea la imagen misma, se detiene y no la guarda.
// 3. La registra en src/data/photos.ts con el crédito "Foto: Camila Moreno".
// La foto original se queda en referencia/ (privada, no se publica).

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { landmarks } from '../src/data/landmarks.ts'
import { referencePoints } from '../src/data/referencePoints.ts'
import { openEdge } from './edge.ts'
import { readPhotos, toWebp, writePhotos } from './photos-download.ts'

const ROOT = new URL('../', import.meta.url)
// Carpeta de entrada (por defecto referencia/fotos-propias/; se puede pasar otra para probar).
const IN_DIR = process.argv[2] ? new URL(`file:///${process.argv[2].replace(/\\/g, '/').replace(/\/?$/, '/')}`) : new URL('referencia/fotos-propias/', ROOT)
const OUT_DIR = new URL('public/fotos/', ROOT)
const AUTHOR = 'Camila Moreno'
const MIME: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png' }

/**
 * Los pedazos ("chunks") de un WebP. Solo se aceptan los de la imagen: VP8, VP8L, VP8X (cabecera)
 * y ALPH (transparencia). EXIF, XMP o ICCP (datos del celular) hacen que la foto se rechace.
 */
export function webpChunks(data: Buffer): string[] {
  if (data.toString('ascii', 0, 4) !== 'RIFF' || data.toString('ascii', 8, 12) !== 'WEBP') throw new Error('No es un WebP')
  const chunks: string[] = []
  for (let at = 12; at + 8 <= data.length;) {
    const size = data.readUInt32LE(at + 4)
    chunks.push(data.toString('ascii', at, at + 4))
    at += 8 + size + (size % 2)
  }
  return chunks
}
const IMAGE_CHUNKS = new Set(['VP8 ', 'VP8L', 'VP8X', 'ALPH'])

/**
 * Deja en el WebP solo los pedazos de la imagen (quita ICCP, EXIF y XMP) y apaga sus marcas en la
 * cabecera VP8X. Edge agrega un perfil de color genérico (ICCP); no es del celular, pero se quita igual.
 */
export function onlyImage(data: Buffer): Buffer {
  const parts: Buffer[] = []
  for (let at = 12; at + 8 <= data.length;) {
    const size = data.readUInt32LE(at + 4)
    const name = data.toString('ascii', at, at + 4)
    const chunk = Buffer.from(data.subarray(at, at + 8 + size + (size % 2)))
    if (name === 'VP8X') chunk[8] &= ~(0x20 | 0x08 | 0x04) // marcas de ICC, EXIF y XMP
    if (IMAGE_CHUNKS.has(name)) parts.push(chunk)
    at += 8 + size + (size % 2)
  }
  const body = Buffer.concat([Buffer.from('WEBP'), ...parts])
  const head = Buffer.alloc(8)
  head.write('RIFF', 0, 'ascii')
  head.writeUInt32LE(body.length, 4)
  return Buffer.concat([head, body])
}

const ids = new Set([...landmarks.map((l) => l.id), ...(referencePoints ?? []).map((r) => r.id)])

if (!existsSync(IN_DIR)) {
  mkdirSync(IN_DIR, { recursive: true })
  console.log('Creé la carpeta referencia/fotos-propias/. Pon ahí las fotos (<id>.jpg) y vuelve a correr el script.')
  process.exit(0)
}
const files = readdirSync(IN_DIR).filter((f) => /\.(jpe?g|png)$/i.test(f))
if (!files.length) {
  console.log('No hay fotos en la carpeta. Los nombres de archivo están en referencia/fotos-por-tomar.md.')
  process.exit(0)
}

mkdirSync(OUT_DIR, { recursive: true })
const photos = await readPhotos()
const edge = await openEdge({ port: 9336 })
let done = 0
try {
  for (const file of files) {
    const id = file.replace(/\.[^.]+$/, '').toLowerCase()
    if (!ids.has(id)) {
      console.log(`   ✗ ${file}: "${id}" no es el id de ningún lugar (mira referencia/fotos-por-tomar.md)`)
      continue
    }
    const ext = file.split('.').pop()!.toLowerCase()
    const original = readFileSync(new URL(file, IN_DIR))
    const hadGps = original.includes(Buffer.from('GPS')) || original.includes(Buffer.from('Exif'))
    const converted = await toWebp(edge, original, MIME[ext], 0.8)
    const webp = { ...converted, data: onlyImage(converted.data) }
    const extra = webpChunks(webp.data).filter((c) => !IMAGE_CHUNKS.has(c))
    if (extra.length || webp.data.includes(Buffer.from('Exif')) || webp.data.includes(Buffer.from('GPS'))) {
      console.log(`   ✗ ${file}: el WebP todavía trae datos internos (${extra.join(', ') || 'EXIF/GPS'}); no se guarda`)
      continue
    }
    writeFileSync(new URL(`${id}.webp`, OUT_DIR), webp.data)
    photos[id] = { url: `/fotos/${id}.webp`, author: AUTHOR, license: '', provider: 'propia', width: webp.width, height: webp.height }
    done++
    console.log(`   ✓ ${id}: ${webp.width}×${webp.height}, ${Math.round(webp.data.length / 1024)} KB${hadGps ? ' · datos del celular (EXIF/GPS) borrados' : ''}`)
  }
} finally {
  edge.close()
}
writePhotos(photos)
console.log(`\nListo: ${done} foto(s) propia(s) registradas en src/data/photos.ts con el crédito "Foto: ${AUTHOR}".`)
