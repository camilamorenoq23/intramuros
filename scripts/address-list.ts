// Lista de direcciones POR CONFIRMAR en el terreno (Fase 5, Paso B).
// Uso: node scripts/address-list.ts  →  referencia/direcciones-por-confirmar.md
//
// La ficha muestra calle y número solo si vienen de OSM (addr:*) o los confirmó Camila
// (src/data/confirmedAddresses.ts). Esta lista junta los lugares a los que les falta algo, para
// que Camila los complete cuando pase por ahí.

import { writeFileSync } from 'node:fs'
import { CATEGORY_LABELS } from '../src/components/categories.ts'
import { quizCtx } from '../src/logic/appModel.ts'
import { addressName, blockSides, placeAddress } from '../src/logic/placeCard.ts'

const streetName = (id: string) => addressName(quizCtx.data.streets.find((s) => s.id === id)!)
const onlyBetween: string[] = []
const noNumber: string[] = []
const done: string[] = []

for (const l of quizCtx.data.landmarks) {
  const a = placeAddress(quizCtx, l.id)
  if (!a) continue
  const label = `**${l.name}** (${CATEGORY_LABELS[l.category].toLowerCase()})`
  if (a.source === 'manzana') {
    const sides = [...new Set(blockSides(quizCtx, l.id).map((s) => streetName(s.streetId)))]
    onlyBetween.push(`- [ ] ${label}: hoy dice "${a.between![0].toUpperCase()}${a.between!.slice(1)}". Su manzana da a ${sides.join(', ')}. ` +
      `(id: \`${l.id}\`)`)
  } else if (!/\d/.test(a.street ?? '')) {
    noNumber.push(`- [ ] ${label}: ${a.street}, ${a.between} (calle de OSM). Falta el número.`)
  } else {
    done.push(`- ${label}: ${a.street}${a.also.length ? ` (otra entrada: ${a.also.join(', ')})` : ''} · ${a.source === 'osm' ? 'OSM' : 'confirmada por Camila'}`)
  }
}

const md = `# Direcciones por confirmar (Fase 5, Paso B)

Generado por \`node scripts/address-list.ts\`. La ficha muestra **calle y número solo si vienen de
OSM o los confirmó Camila**; si no, solo "Entre X e Y". Cuando pases por un lugar, anota la calle y
el número de su puerta principal (y si tiene otra salida). Se agregan en
\`src/data/confirmedAddresses.ts\` y esta lista se vuelve a generar.

## Solo "entre…": falta la calle y el número (${onlyBetween.length})

${onlyBetween.join('\n')}

## Con calle (de OSM), falta el número (${noNumber.length})

${noNumber.join('\n')}

## Completas (${done.length})

${done.join('\n')}

Las plazas y el Paseo Peatonal Pizarro no llevan dirección: su ficha nombra las calles que los rodean.
`
writeFileSync(new URL('../referencia/direcciones-por-confirmar.md', import.meta.url), md)
console.log(`Solo "entre": ${onlyBetween.length} · falta número: ${noNumber.length} · completas: ${done.length}`)
