// Paseos de EJEMPLO del recorrido guiado (Fase 6, Paso A), para que Camila verifique en el terreno
// (o en el mapa) que izquierda y derecha estén bien.
// Uso: node scripts/tour-examples.ts  →  referencia/recorrido-ejemplos.md

import { writeFileSync } from 'node:fs'
import { quizCtx } from '../src/logic/appModel.ts'
import { answerText, correctAnswer } from '../src/logic/questions/answers.ts'
import { TYPE_LABELS } from '../src/logic/questions/types.ts'
import { blocksPhrase, buildTour, tourQuestion, TOUR_GRID } from '../src/logic/tour.ts'

const name = (id: string) => quizCtx.data.landmarks.find((l) => l.id === id)?.name ?? id
const CASES: { title: string; known: string[]; note?: string }[] = [
  {
    title: 'Alguien que conoce la Catedral y el Mercado Central',
    known: ['catedral-de-trujillo', 'mercado-central'],
    note: 'El Mercado Central todavía no tiene foto, así que no sale en "¿Qué lugares conoces?" hasta que Camila tome la suya (es la primera de referencia/fotos-por-tomar.md). El cálculo igual acepta cualquier lugar.',
  },
  { title: 'Alguien que conoce El Recreo', known: ['plazuela-el-recreo'] },
  { title: 'Alguien que no conoce nada ("No conozco ninguno")', known: [] },
  { title: 'Alguien que conoce la Casa de la Emancipación y la Iglesia San Agustín', known: ['casa-de-la-emancipacion', 'iglesia-san-agustin'] },
]

const sections = CASES.map(({ title, known, note }) => {
  const tour = buildTour(quizCtx, known)
  const legs = tour.legs.map((leg, i) => {
    const n = i + 1
    const lines = [
      `### Tramo ${n}: ${name(leg.from)} → ${name(leg.to)} (${blocksPhrase(leg.blocks)})`,
      '',
      ...leg.sentences.map((s) => `- [ ] ${s}`),
      '',
      `<sub>El mapa gira ${leg.runs.length === 1 ? 'una vez' : `${leg.runs.length} veces (una por calle)`} para que avances hacia arriba: ${leg.runs.map((r) => `${quizCtx.data.streets.find((s) => s.id === r.streetId)!.name} ${r.toward || '(Av. España)'}`).join(' → ')}.</sub>`,
    ]
    if (tour.questionAfter.includes(n)) {
      const q = tourQuestion(quizCtx, tour, n, 7)
      if (q) {
        lines.push('', `> **Mini pregunta** (${TYPE_LABELS[q.type]}, fácil): ${q.prompt}${q.photo ? ` _(foto ${name(q.photo)})_` : ''}  `)
        lines.push(`> Respuesta: ${answerText(quizCtx, q, correctAnswer(q))}`)
      }
    }
    return lines.join('\n')
  })
  return `## ${title}

${note ? `${note}\n\n` : ''}**Paradas (${tour.stops.length}):** ${tour.stops.map((id, i) => `${i + 1}. ${name(id)}${known.includes(id) ? ' (la conoce)' : ''}`).join(' · ')}

${legs.join('\n\n')}

**Al terminar quedan como "vistos":** calles ${tour.streets.map((s) => quizCtx.data.streets.find((x) => x.id === s)!.name).join(', ')}; lugares ${tour.places.map(name).join(', ')}.
`
})

const md = `# Recorrido guiado: 4 paseos de ejemplo (Fase 6, Paso B)

Generado por \`node scripts/tour-examples.ts\` con el cálculo real (src/logic/tour.ts). Privado.

**Cómo verificar.** El mapa del paseo gira para que siempre avances hacia arriba (como un GPS):
"a tu izquierda" y "a tu derecha" son desde donde caminas. Para revisar una frase, párate (o
imagínate) en la esquina, mirando hacia el lado del óvalo que dice la frase ("hacia el lado de
El Recreo"), y marca la casilla si el lugar queda de ese lado. Si alguna está mal, anótala aquí.

Una prueba automática ya compara cada izquierda/derecha con la regla del orden de las calles
(al caminar hacia Larco, el lado de Moche queda a la izquierda; hacia Mansiche, el de Larco), pero
la última palabra la tiene la calle.

**Forma del paseo (Paso B).** Sale del lugar que conoces más lejano a la Plaza de Armas y termina siempre en
la Plaza; pasa por los otros lugares que conoces y completa con lugares famosos del mismo sector del centro.
Llega por la puerta principal (confirmada, de OSM o propuesta: ver referencia/puertas-por-confirmar.md).

Los 12 lugares de "¿Qué lugares conoces?": ${TOUR_GRID.map(name).join(', ')}.

${sections.join('\n')}`
writeFileSync(new URL('../referencia/recorrido-ejemplos.md', import.meta.url), md)
console.log('Escrito referencia/recorrido-ejemplos.md')
