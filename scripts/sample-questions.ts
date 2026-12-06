// Genera referencia/preguntas-muestra.md: 5 preguntas de cada tipo, armadas por el
// motor de preguntas a partir de los datos, con su respuesta y su explicación.
// Uso: node scripts/sample-questions.ts
// Siempre usa las mismas semillas, así el archivo solo cambia si cambian los datos o el motor.

import { writeFileSync } from 'node:fs'
import * as data from '../src/data/index.ts'
import { buildCityMap } from '../src/logic/cityMap.ts'
import { cornerName } from '../src/logic/explore.ts'
import { generate } from '../src/logic/questions/engine.ts'
import { createRng } from '../src/logic/questions/random.ts'
import { DIFFICULTY_LABELS, QUESTION_TYPES, TYPE_LABELS, type Difficulty, type Question } from '../src/logic/questions/types.ts'

const model = buildCityMap({ ...data, areas: data.mapAreas })
const ctx = { data, model }
const PLAN: Difficulty[] = ['facil', 'facil', 'medio', 'medio', 'dificil']

const MODE_TEXT = {
  choice: 'elegir una opción',
  truefalse: 'verdadero o falso',
  order: 'ordenar arrastrando',
  map: 'tocar el mapa',
} as const

function answerText(q: Question): string {
  const b = q.body
  if (b.mode === 'choice') return b.options.find((o) => o.id === b.answer)!.label
  if (b.mode === 'truefalse') return b.answer ? 'Verdadero' : 'Falso'
  if (b.mode === 'order') return b.answer.map((id) => b.items.find((i) => i.id === id)!.label).join(' → ')
  return b.answer.kind === 'corner' ? `la esquina ${cornerName(b.answer.id, data)}` : b.answer.id
}

const lines: string[] = [
  '# Preguntas de muestra (Fase 3 · Paso A)',
  '',
  'Generadas automáticamente por el motor de preguntas (`src/logic/questions/`) a partir de los datos del mapa.',
  'Para volver a generarlas: `node scripts/sample-questions.ts`.',
  '',
  'Cada tipo tiene 5 preguntas: 2 fáciles, 2 medias y 1 difícil.',
  '',
]

QUESTION_TYPES.forEach((type, t) => {
  lines.push(`## ${t + 1}. ${TYPE_LABELS[type]}`, '')
  const used = new Set<string>()
  PLAN.forEach((difficulty, k) => {
    const q = generate(ctx, createRng(1000 * (t + 1) + 37 * (k + 1)), type, difficulty, used)
    if (!q) throw new Error(`No se pudo generar ${type} ${difficulty}`)
    used.add(q.id)
    lines.push(`### ${t + 1}.${k + 1} · ${DIFFICULTY_LABELS[difficulty]} · ${MODE_TEXT[q.body.mode]}`, '')
    lines.push(q.prompt, '')
    if (q.clues) {
      q.clues.forEach((c, i) => lines.push(`${i + 1}. ${c}`))
      lines.push('')
    }
    const b = q.body
    if (b.mode === 'choice') lines.push(`Opciones: ${b.options.map((o) => o.label).join(' · ')}`, '')
    if (b.mode === 'order') lines.push(`Se muestran así: ${b.items.map((i) => i.label).join(' · ')}`, '')
    if (q.map) lines.push(`Mapa: ${q.map.perspective === 'classic' ? 'vista clásica' : `entrando por ${data.entries.find((e) => `entry:${e.id}` === q.map!.perspective)?.name}`}, ${q.map.names ? 'con nombres' : 'sin nombres'}${q.map.places ? '' : ' ni íconos'} (al responder se ve todo).`, '')
    lines.push(`**Respuesta:** ${answerText(q)}`, '')
    lines.push(`**Por qué:** ${q.explanation}`, '')
    lines.push(`<sub>id: \`${q.id}\`</sub>`, '')
  })
})

writeFileSync('referencia/preguntas-muestra.md', lines.join('\n'))
console.log('✅ referencia/preguntas-muestra.md')
