// Datos VERIFICABLES para las descripciones de las fichas (Fase 5, Paso A).
// Uso: node scripts/place-facts.ts   (después de node scripts/commons-photos.ts)
//
// Para cada lugar y punto de referencia con Wikidata (de referencia/fotos/candidatas.json) lee de
// Wikidata: qué es (P31), desde cuándo (P571), declaratoria de patrimonio (P1435), estilo (P149),
// arquitecto (P84), religión (P140) y su artículo de Wikipedia en español.
// Con eso arma un BORRADOR de 2 o 3 frases con palabras propias, con la fuente de cada dato al
// lado: referencia/descripciones-wikidata.md (antes descripciones-borrador.md; ese nombre es ahora del Paso B). Lo que no se puede verificar, no se pone.
// Además: dirección (addr:* de OSM o calculada, marcada) y "cómo llegar desde la Plaza de Armas".
// Respuestas guardadas en referencia/fotos/cache/. User-Agent genérico (sin datos personales).

import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { CATEGORY_LABELS } from '../src/components/categories.ts'
import { quizCtx } from '../src/logic/appModel.ts'
import { blockSentence } from '../src/logic/describe.ts'
import { placeAddress, walkText } from '../src/logic/placeCard.ts'

const ROOT = new URL('../referencia/', import.meta.url)
const CACHE = new URL('fotos/cache/', ROOT)
const UA = 'intramuros-scripts/1.0'
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function getJson(url: string): Promise<any> {
  const file = new URL(`${createHash('sha1').update(url).digest('hex').slice(0, 20)}.json`, CACHE)
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'))
  for (let attempt = 1; attempt <= 6; attempt++) {
    const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } })
    if (res.ok) {
      const json = await res.json()
      writeFileSync(file, JSON.stringify(json))
      await wait(1000)
      return json
    }
    const retryAfter = Number(res.headers.get('retry-after')) || 0
    console.log(`   (${res.status}; espero ${Math.max(retryAfter, 15 * attempt)} s)`)
    await wait(Math.max(retryAfter, 15 * attempt) * 1000)
  }
  throw new Error(`No se pudo leer ${url}`)
}

interface Candidate { place: { id: string; name: string; group: string }; wikidata?: { id: string; how: string } }
const candidates: Candidate[] = JSON.parse(readFileSync(new URL('fotos/candidatas.json', ROOT), 'utf8'))

const entities = async (ids: string[], props = 'claims|sitelinks|labels'): Promise<Record<string, any>> => {
  const out: Record<string, any> = {}
  for (let i = 0; i < ids.length; i += 50) {
    const j = await getJson(`https://www.wikidata.org/w/api.php?${new URLSearchParams({ action: 'wbgetentities', ids: ids.slice(i, i + 50).join('|'), props, languages: 'es|en', sitefilter: 'eswiki', format: 'json' })}`)
    Object.assign(out, j.entities)
  }
  return out
}

const ids = [...new Set(candidates.flatMap((c) => (c.wikidata ? [c.wikidata.id] : [])))]
const ents = await entities(ids)
const PROPS = { P31: 'es', P571: 'desde', P1435: 'patrimonio', P149: 'estilo', P84: 'arquitecto', P140: 'religión' } as const
const claimIds = (e: any, p: string): string[] => (e?.claims?.[p] ?? []).flatMap((c: any) => (c.mainsnak?.datavalue?.value?.id ? [c.mainsnak.datavalue.value.id] : []))
const referenced = [...new Set(Object.values(ents).flatMap((e) => ['P31', 'P1435', 'P149', 'P84', 'P140'].flatMap((p) => claimIds(e, p))))]
const labels = await entities(referenced, 'labels')
const label = (q: string) => labels[q]?.labels?.es?.value ?? labels[q]?.labels?.en?.value ?? q
const year = (e: any): string | null => {
  const t: string | undefined = e?.claims?.P571?.[0]?.mainsnak?.datavalue?.value?.time
  const precision: number | undefined = e?.claims?.P571?.[0]?.mainsnak?.datavalue?.value?.precision
  if (!t) return null
  const y = t.slice(1, 5).replace(/^0+/, '')
  return precision !== undefined && precision < 9 ? `el siglo ${Math.ceil(Number(y) / 100)}` : y
}

/** Qué es, con su artículo, para la primera frase ("una iglesia", "un museo"). */
const KIND: Record<string, string> = {
  church: 'una iglesia', school: 'un colegio', university: 'un local universitario', square: 'una plaza',
  walk: 'un paseo peatonal', shop: 'un lugar de compras', bank: 'un banco', service: 'un lugar de servicios',
  culture: 'un lugar de cultura y espectáculos', museum: 'un museo', casona: 'una casona', government: 'una sede de gobierno',
  justice: 'una sede judicial', health: 'un hospital', sport: 'un lugar de deporte',
}
/** "La Catedral de Trujillo", "El Museo del Juguete", "Las Galerías Minchola"; las marcas y siglas, sin artículo. */
function withArticle(name: string): string {
  const first = name.split(' ')[0]
  if (/^(Iglesia|Catedral|Plaza|Plazuela|Casa|Municipalidad|Corte|Universidad|Piscina|Muralla|Portada)$/.test(first)) return `La ${name}`
  if (/^(Museo|Teatro|Palacio|Colegio|Mercado|Hotel|Hospital|Paseo|Club|Coliseo|Banco|Supermercado|Paraninfo|Baluarte|Estadio)$/.test(first)) return `El ${name}`
  if (first === 'Galerías') return `Las ${name}`
  return name
}
const wdLink = (q: string, p?: string) => `[Wikidata ${q}${p ? ` · ${p}` : ''}](https://www.wikidata.org/wiki/${q}${p ? `#${p}` : ''})`
const lower = (s: string) => s[0].toLowerCase() + s.slice(1)

const sections: string[] = []
const years: string[] = []
let withFacts = 0
for (const c of candidates) {
  const landmark = quizCtx.data.landmarks.find((l) => l.id === c.place.id)
  const ref = quizCtx.data.referencePoints?.find((r) => r.id === c.place.id)
  const e = c.wikidata ? ents[c.wikidata.id] : undefined
  const q = c.wikidata?.id
  const facts: { text: string; source: string }[] = []
  // 1. Qué es y dónde está (de los datos de la app, que salen de OSM).
  const type = landmark ? lower(CATEGORY_LABELS[landmark.category]) : ref?.kind === 'building' ? 'punto de referencia' : 'resto de la muralla'
  const address = landmark ? placeAddress(quizCtx, landmark.id) : null
  const block = landmark?.streets?.length ? blockSentence(landmark.streets, quizCtx.data.streets) : null
  const where = address ? `en ${address.street}, ${address.between}` : block ? lower(block).replace(/\.$/, '') : ref?.inside ? 'dentro del óvalo' : 'fuera del óvalo, junto a la Av. España'
  facts.push({ text: `${c.place.name}: ${type}, ${where}.`, source: address?.source === 'osm' ? 'OSM (addr:street) y la manzana de la app' : 'manzana de la app (OSM)' })
  // 2. Datos de Wikidata (solo si existen).
  if (e && q) {
    const y = year(e)
    if (y) {
      facts.push({ text: `Su origen (fundación o construcción) se registra en ${y}.`, source: wdLink(q, 'P571') })
      years.push(`${c.place.name}: ${y}`)
    }
    const heritage = claimIds(e, 'P1435').map(label)
    if (heritage.length) facts.push({ text: `Tiene la declaratoria de ${heritage.join(' y ')}.`, source: wdLink(q, 'P1435') })
    const style = claimIds(e, 'P149').map(label)
    if (style.length) facts.push({ text: `Su estilo: ${style.join(', ')}.`, source: wdLink(q, 'P149') })
    const architect = claimIds(e, 'P84').map(label)
    if (architect.length) facts.push({ text: `Arquitecto: ${architect.join(', ')}.`, source: wdLink(q, 'P84') })
  }
  if (facts.length > 1) withFacts++
  const instance = e && q ? claimIds(e, 'P31').map(label) : []
  const wiki = e?.sitelinks?.eswiki?.title as string | undefined
  // Borrador: frases cortas, con palabras propias, armadas solo con los datos de arriba.
  const draft = [
    `${withArticle(c.place.name)} es ${landmark ? KIND[landmark.category] : ref?.kind === 'building' ? 'un punto de referencia' : 'un resto de la antigua muralla'}${ref && !ref.inside ? ' cercano al' : ' del'} Centro Histórico, ${where}.`,
    ...facts.slice(1).map((f) => f.text),
  ].slice(0, 3)
  sections.push(`## ${c.place.name} (${c.place.group})

**Borrador** (${draft.length} ${draft.length === 1 ? 'frase' : 'frases'}): ${draft.join(' ')}

| Dato | Fuente |
|---|---|
${facts.map((f) => `| ${f.text} | ${f.source} |`).join('\n')}
${address ? `| Dirección: ${address.street} (${address.source === 'osm' ? 'de OSM, addr:street' : '**calculada**: el lado de su manzana más cercano; revisar'}), ${address.between} | ${address.source === 'osm' ? 'OSM' : 'cálculo de la app'} |\n` : ''}${landmark && walkText(quizCtx, landmark.id) ? `| Cómo llegar: ${walkText(quizCtx, landmark.id)} | grafo de la app (a pie) |\n` : ''}
${q ? `Wikidata: ${wdLink(q)}${c.wikidata!.how !== 'OSM' ? ' (encontrado por nombre y cercanía: **revisar**)' : ''}${instance.length ? ` · es: ${instance.join(', ')}` : ''}` : 'Sin Wikidata: solo datos de la app.'}${wiki ? ` · para verificar (no copiar): [Wikipedia: ${wiki}](https://es.wikipedia.org/wiki/${encodeURIComponent(wiki.replace(/ /g, '_'))})` : ''}
${facts.length === 1 ? '\n_Sin datos verificables extra: la descripción queda en una frase (o se completa con una fuente nueva)._\n' : ''}`)
}

writeFileSync(new URL('descripciones-wikidata.md', ROOT), `# Descripciones de las fichas: borrador (Fase 5, Paso A)

Generado por \`node scripts/place-facts.ts\`. Reglas: 2 o 3 frases con **palabras propias** (nada
copiado de Wikipedia), **solo datos verificables**, sin opiniones, y la **fuente de cada dato al lado**.
Si un dato no se puede verificar, no se pone. Los enlaces a Wikipedia son para que una persona
verifique, no para copiar.

- Lugares y puntos de referencia: ${candidates.length}. Con algún dato de Wikidata además de su ubicación: ${withFacts}.
- Las direcciones **calculadas** (sin addr:* en OSM) pueden equivocarse de lado de la manzana: revisar
  en el terreno (ej.: la Casa de la Emancipación, Jr. Pizarro 610, sale calculada en Gamarra).
- **Años a confirmar con una segunda fuente** (Wikidata a veces tiene errores; ej.: un año muy
  cercano a la fundación de la ciudad, 1534–1535, es sospechoso): ${years.join('; ') || 'ninguno'}.
- Las frases de "tipo + dirección" las arma la app con sus datos; las de año, patrimonio y estilo
  salen de Wikidata. En el Paso B se pulen a mano (y se cuidan los artículos: "una iglesia", "un museo").

${sections.join('\n')}`)
console.log(`Escrito referencia/descripciones-wikidata.md (${candidates.length} lugares; ${withFacts} con datos de Wikidata).`)
