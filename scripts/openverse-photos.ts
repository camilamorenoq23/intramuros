// Fotos candidatas de FLICKR para las fichas (Fase 5, Paso B, punto 5).
// Uso: node scripts/openverse-photos.ts   (después de node scripts/commons-photos.ts)
//
// Busca en Openverse (api.openverse.org), el buscador abierto de imágenes con licencia libre de la
// fundación WordPress, que indexa las fotos de Flickr con su licencia. NO necesita clave (sin cuenta:
// hasta 100 consultas por minuto y 1000 por día). Solo fotos de Flickr con licencia CC0, CC BY o
// CC BY-SA (nada "NC", "ND" ni "marca de dominio público"), que digan Perú / La Libertad y que
// nombren el lugar (en el título o en sus etiquetas).
// Escribe referencia/fotos/flickr.json y agrega una sección "Flickr" a referencia/fotos-candidatas.md.
// Caché en referencia/fotos/cache/. User-Agent genérico (sin datos personales).
// Unsplash NO se usa todavía: su API pide una clave (ver referencia/unsplash-clave.md).

import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { landmarks } from '../src/data/landmarks.ts'
import { referencePoints } from '../src/data/referencePoints.ts'

const ROOT = new URL('../referencia/', import.meta.url)
const CACHE = new URL('fotos/cache/', ROOT)
const UA = 'intramuros-scripts/1.0'
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function getJson(url: string): Promise<any> {
  const file = new URL(`${createHash('sha1').update(url).digest('hex').slice(0, 20)}.json`, CACHE)
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'))
  for (let attempt = 1; attempt <= 5; attempt++) {
    const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } })
    if (res.ok) {
      const json = await res.json()
      writeFileSync(file, JSON.stringify(json))
      await wait(1000)
      return json
    }
    const retryAfter = Number(res.headers.get('retry-after')) || 0
    console.log(`   (${res.status}; espero ${Math.max(retryAfter, 20 * attempt)} s)`)
    await wait(Math.max(retryAfter, 20 * attempt) * 1000)
  }
  throw new Error(`No se pudo leer ${url}`)
}

const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
// Palabras que no sirven para reconocer un lugar (están en muchos nombres).
const GENERIC = new Set(['de', 'del', 'la', 'las', 'el', 'los', 'y', 'e', 'en', 'trujillo', 'peru', 'iglesia', 'casa', 'colegio',
  'plaza', 'plazuela', 'monasterio', 'universidad', 'nacional', 'teatro', 'museo', 'hotel', 'centro', 'banco', 'galerias', 'jr', 'av',
  'provincial', 'municipalidad', 'superior', 'corte', 'justicia', 'libertad', 'san', 'santa', 'santo', 'paseo', 'peatonal', 'supermercado'])
const keyWords = (name: string) => plain(name).split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !GENERIC.has(w))

export interface FlickrPhoto {
  title: string
  page: string
  url: string
  thumb: string
  width: number
  height: number
  author: string
  license: string
  licenseUrl: string
}

interface Place { id: string; name: string; aliases?: string[]; group: string }
const places: Place[] = [
  ...landmarks.map((l) => ({ ...l, group: 'lugar' })),
  ...referencePoints.map((r) => ({ ...r, group: 'punto de referencia' })),
]
const LICENSES: Record<string, string> = { cc0: 'CC0', by: 'CC BY', 'by-sa': 'CC BY-SA' }

const out: Record<string, FlickrPhoto[]> = {}
for (const place of places) {
  const names = [place.name, ...(place.aliases ?? [])]
  const keys = [...new Set(names.flatMap(keyWords))]
  // Sin palabras propias (ej.: "Muralla", "Bomberos") la búsqueda traería cualquier cosa: se usa el nombre entero.
  const query = `${place.name} trujillo`
  const j = await getJson(`https://api.openverse.org/v1/images/?${new URLSearchParams({ q: query, source: 'flickr', license: 'cc0,by,by-sa', page_size: '20' })}`)
  const found: FlickrPhoto[] = []
  for (const r of j.results ?? []) {
    const text = plain([r.title, r.description ?? '', ...(r.tags ?? []).map((t: { name: string }) => t.name)].join(' '))
    const inPeru = /\bperu\b|la ?libertad|trujillo ?peru/.test(text)
    const named = keys.length ? keys.some((k) => text.includes(k)) : text.includes(plain(place.name))
    if (!inPeru || !named || !LICENSES[r.license]) continue
    found.push({
      title: r.title,
      page: r.foreign_landing_url,
      url: r.url,
      thumb: r.thumbnail,
      width: r.width ?? 0,
      height: r.height ?? 0,
      author: r.creator ?? 'Autor desconocido',
      license: `${LICENSES[r.license]}${r.license === 'cc0' ? '' : ` ${r.license_version}`}`,
      licenseUrl: r.license_url,
    })
  }
  // Primero las apaisadas y grandes (sirven mejor para una ficha).
  found.sort((a, b) => Number(b.width >= b.height) - Number(a.width >= a.height) || b.width - a.width)
  out[place.id] = found.slice(0, 6)
  console.log(`   ${found.length ? '✓' : '·'} ${place.name}: ${out[place.id].length}`)
}

writeFileSync(new URL('fotos/flickr.json', ROOT), JSON.stringify(out, null, 1))
const total = Object.values(out).reduce((s, x) => s + x.length, 0)
const withAny = places.filter((p) => out[p.id].length)
const section = `

# Flickr (por Openverse, sin clave)

Generado por \`node scripts/openverse-photos.ts\`. Solo fotos de Flickr con licencia CC0, CC BY o CC BY-SA,
que mencionan Perú / La Libertad y el nombre del lugar. **${total} fotos** para **${withAny.length} lugares**.
Antes de publicar una, abrir su página de Flickr y comprobar que la licencia siga igual.

${withAny.map((p) => `## ${p.name} (Flickr)

${out[p.id].map((f, i) => `${i + 1}. ![${f.title}](${f.thumb})  \n   [${f.title}](${f.page}) · ${f.author} · ${f.license} · ${f.width}×${f.height}`).join('\n')}
`).join('\n')}`
const mdFile = new URL('fotos-candidatas.md', ROOT)
const md = readFileSync(mdFile, 'utf8').split('\n\n# Flickr (por Openverse')[0]
writeFileSync(mdFile, md + section)
console.log(`\nFlickr: ${total} fotos para ${withAny.length} lugares (${withAny.map((p) => p.name).join(', ')}).`)
