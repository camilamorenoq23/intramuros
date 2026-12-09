// Lista de direcciones POR CONFIRMAR en el terreno (Fase 5, Paso B).
// Uso: node scripts/address-list.ts  →  referencia/direcciones-por-confirmar.md
//
// La ficha muestra calle y número solo si vienen de OSM (addr:*) o los confirmó Camila
// (src/data/confirmedAddresses.ts). Esta lista junta los lugares a los que les falta algo, para
// que Camila los complete cuando pase por ahí.

import { writeFileSync } from 'node:fs'
import { CATEGORY_LABELS } from '../src/components/categories.ts'
import { quizCtx } from '../src/logic/appModel.ts'
import { addressName, blockSides, doorsText, placeAddress } from '../src/logic/placeCard.ts'

const streetName = (id: string) => addressName(quizCtx.data.streets.find((s) => s.id === id)!)
// Notas de algunas confirmadas (cierre de la Fase 5).
const NOTES: Record<string, string> = {
  'iglesia-san-agustin': '"Bolívar 518" sale en una sola guía turística: sin segunda fuente, va sin número',
  'iglesia-san-francisco': 'se entra por las dos; "Colón 744" (Andina) no coincide y se descartó',
}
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
  } else if (a.source === 'osm' && !/\d/.test(a.street ?? '')) {
    noNumber.push(`- [ ] ${label}: ${a.street}, ${a.between} (calle de OSM). Falta el número.`)
  } else {
    // Confirmadas por Camila: completas aunque no lleven número (las iglesias se conocen por su calle).
    done.push(`- ${label}: ${doorsText(a) ?? a.street} · ${a.source === 'osm' ? 'OSM' : 'confirmada por Camila'}${NOTES[l.id] ? ` (${NOTES[l.id]})` : ''}`)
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
