// Informe de las descripciones de las fichas (Fase 5, Paso B, punto 1).
// Uso: node scripts/descriptions-report.ts
// Lee src/data/descriptions.ts y escribe referencia/descripciones-borrador.md: el texto de cada
// ficha, cada dato con sus fuentes, dónde se revisaron los rasgos y la lista de lo que se QUITÓ
// porque no se pudo confirmar con dos fuentes.

import { writeFileSync } from 'node:fs'
import { landmarks } from '../src/data/landmarks.ts'
import { referencePoints } from '../src/data/referencePoints.ts'
import { descriptions } from '../src/data/descriptions.ts'

// Datos que se buscaron y NO entran (regla: año, estilo o fecha con DOS fuentes que coincidan).
const REMOVED: { place: string; what: string; why: string }[] = [
  { place: 'Iglesia de La Merced', what: '"1536" como año de fundación', why: 'Las fuentes no coinciden (1535, 1536, 1634, 1636). Queda "siglo XVII" para la iglesia actual (Lonely Planet y Frommer\'s).' },
  { place: 'Iglesia de La Merced', what: 'estilo "literatura del barroco"', why: 'No es un estilo de arquitectura y ninguna fuente lo respalda.' },
  { place: 'Catedral', what: 'estilo "churrigueresco"', why: 'Una sola fuente. Quedan 1647 (inicio) y el terremoto de 1759 (dos fuentes cada uno).' },
  { place: 'Plaza de Armas', what: 'inauguración del monumento en 1929', why: 'Una sola fuente.' },
  { place: 'Casa Urquiaga', what: 'año de construcción (1604) y 1972', why: 'Las fuentes no coinciden (1604 / inicios del siglo XIX); 1972 con una sola fuente.' },
  { place: 'Palacio Iturregui', what: '1842 y "neoclásico"', why: 'No hay dos fuentes que coincidan. Queda "siglo XIX".' },
  { place: 'Casa Ganoza Chopitea', what: '1735 y "barroca"', why: 'Una sola fuente.' },
  { place: 'Iglesia y Monasterio El Carmen', what: '1724 / 1725', why: 'Las fuentes no coinciden. Queda "siglo XVIII".' },
  { place: 'Casa de la Emancipación', what: 'sede del primer Congreso Constituyente', why: 'Una sola fuente (History Hit).' },
  { place: 'Iglesia de Belén', what: 'fecha', why: 'Las fuentes no coinciden (1876 / 1710-1720).' },
  { place: 'Hospital Belén', what: '1551', why: 'No se encontró ninguna fuente.' },
  { place: 'Teatro Municipal', what: '1876 y declaratoria de 1972', why: 'Una sola fuente cada uno.' },
  { place: 'Coliseo Gran Chimú', what: '1971', why: 'Solo Wikidata, sin otra fuente.' },
  { place: 'Paraninfo de la UNT', what: 'relación con la antigua Iglesia de la Compañía', why: 'Solo una etiqueta de Wikidata; la búsqueda no lo confirmó.' },
  { place: 'Santa Ana, San Lorenzo, Santa Clara, San Francisco, Santo Domingo', what: 'fechas y estilos', why: 'No se encontraron dos fuentes que coincidan.' },
]

// Dudas que encontró la investigación (para Camila y su mentor).
const DOUBTS = [
  'La foto elegida para la Iglesia San Francisco tiene escrito "Padres Carmelitas" sobre la puerta: puede ser otra iglesia. Su ficha NO describe cómo se ve hasta confirmarlo.',
  'Andina da la Iglesia San Agustín en Jr. Bolívar 518, pero OSM la pone sobre Orbegoso (la ficha usa OSM).',
  'Andina da la Iglesia Santo Domingo en Jr. Bolognesi 438, pero OSM la pone sobre Pizarro.',
  'Andina da la Iglesia San Francisco en Colón 744, que no coincide con su manzana.',
]

const SEEN = { foto: 'la foto elegida', 'street-view': 'Street View (captura de feb. 2026)' } as const
const places = [...landmarks.map((l) => ({ id: l.id, name: l.name })), ...(referencePoints ?? []).map((r) => ({ id: r.id, name: r.name }))]

const lines: string[] = [
  '# Descripciones de las fichas (Fase 5, Paso B)',
  '',
  'Archivo GENERADO por `node scripts/descriptions-report.ts` desde src/data/descriptions.ts. No editar a mano.',
  '',
  'Reglas: palabras propias, en "tú", sin opiniones. Todo año, siglo, estilo o fecha con DOS fuentes que coinciden',
  '(una prueba lo revisa: src/logic/descriptions.test.ts). Bancos, comercios y colegios: una frase útil.',
  '"Cómo reconocerlo": solo rasgos que se ven en la foto elegida o en Street View.',
  '',
  '## Lo que se quitó (no se pudo confirmar)',
  '',
  '| Lugar | Dato | Por qué |',
  '|---|---|---|',
  ...REMOVED.map((r) => `| ${r.place} | ${r.what} | ${r.why} |`),
  '',
  '## Dudas',
  '',
  ...DOUBTS.map((d) => `- ${d}`),
  '',
  '## Fichas',
  '',
]
for (const p of places) {
  const d = descriptions[p.id]
  lines.push(`### ${p.name} (\`${p.id}\`)`, '')
  if (!d) {
    lines.push('_Sin descripción._', '')
    continue
  }
  lines.push(`> ${d.about}`)
  if (d.recognize) lines.push('>', `> **Cómo reconocerlo:** ${d.recognize}`)
  lines.push('')
  if (d.seenIn) lines.push(`Rasgos revisados en: ${SEEN[d.seenIn]}.`, '')
  if (d.facts.length) {
    for (const f of d.facts) lines.push(`- ${f.claim} — ${f.sources.map((s) => `[${s.label}](${s.url})`).join(' · ')}`)
    lines.push('')
  }
}
writeFileSync(new URL('../referencia/descripciones-borrador.md', import.meta.url), lines.join('\n'))
const withFacts = Object.values(descriptions).filter((d) => d.facts.length).length
console.log(`Escrito referencia/descripciones-borrador.md (${Object.keys(descriptions).length} fichas; ${withFacts} con datos con fuente; ${REMOVED.length} datos quitados).`)
