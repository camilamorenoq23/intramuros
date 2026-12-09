// "Cómo reconocerlo" POR CONFIRMAR (cierre de la Fase 5).
// Uso: node scripts/recognize-list.ts  →  referencia/reconocer-por-confirmar.md
//
// La app muestra "Cómo reconocerlo" solo si sus rasgos se ven en la foto elegida para ese lugar
// (src/logic/placePhotos.ts, recognizeText). Los demás textos se escribieron mirando Street View
// y quedan ocultos: esta lista los junta, rasgo por rasgo y con de dónde salió cada uno, para que
// Camila los confirme en la calle o en Street View. Al confirmar uno con una foto propia
// (npm run fotos:propias), se cambia su seenIn a 'foto' en src/data/descriptions.ts.

import { writeFileSync } from 'node:fs'
import { CATEGORY_LABELS } from '../src/components/categories.ts'
import { descriptions } from '../src/data/descriptions.ts'
import { quizCtx } from '../src/logic/appModel.ts'
import { placeAddress } from '../src/logic/placeCard.ts'
import { placePhoto, recognizeText } from '../src/logic/placePhotos.ts'
import { streetViewLink } from '../src/logic/streetView.ts'

const ORIGIN: Record<string, string> = {
  'street-view': 'Street View (Google Maps), revisado en la Fase 5, Paso B: no es una foto que se pueda publicar',
  foto: 'una foto que ya no es la elegida',
}
const places = [
  ...quizCtx.data.landmarks.map((l) => ({ id: l.id, name: l.name, kind: CATEGORY_LABELS[l.category].toLowerCase(), card: l })),
  ...(quizCtx.data.referencePoints ?? []).map((r) => ({ id: r.id, name: r.name, kind: 'punto de referencia', card: r })),
]
const pending = places.filter((p) => descriptions[p.id]?.recognize && !recognizeText(p.id, p.card))
const without = places.filter((p) => !descriptions[p.id]?.recognize)

/** Un rasgo por frase (y por parte, si la frase tiene ";"). */
const features = (text: string) => text.split(/(?<=\.)\s+|;\s*/).map((t) => t.trim().replace(/\.$/, '')).filter(Boolean)

const md = `# "Cómo reconocerlo" por confirmar (cierre de la Fase 5)

Generado por \`node scripts/recognize-list.ts\`. Privado (carpeta \`referencia/\`).

**Regla:** la ficha (y "Reconócelo por la foto") muestra "Cómo reconocerlo" **solo si sus rasgos se
ven en la foto elegida** para ese lugar. Estos ${pending.length} lugares no tienen foto elegida: su
texto se escribió mirando Street View y **hoy está oculto**. Para confirmarlo, ve a la calle (o abre
el enlace de Street View) y marca cada rasgo:

- [x] se ve así · [ ] no se ve o cambió (anota cómo se ve ahora).

Cuando todos los rasgos de un lugar estén confirmados y tengas su foto propia
(\`referencia/fotos-propias/<id>.jpg\` + \`npm run fotos:propias\`), se cambia su \`seenIn\` a \`'foto'\`
en \`src/data/descriptions.ts\` y el texto vuelve a verse.

${pending.map((p) => {
  const d = descriptions[p.id]
  const address = placeAddress(quizCtx, p.id)
  const sv = streetViewLink(quizCtx, p.id)
  return `## ${p.name} (${p.kind})

- Dónde: ${address ? `${address.street ?? ''}${address.street && address.between ? ', ' : ''}${address.between ?? ''}` : 'ver su ficha'}${sv ? ` · [abrir Street View](${sv})` : ''}
- Foto en la app: ${placePhoto(p.id, p.card) ? 'sí (pero el texto no salió de ella)' : 'no ("Foto pendiente")'}
- Texto propuesto: "${d.recognize}"
- De dónde salió: ${ORIGIN[d.seenIn ?? 'street-view']}.

${features(d.recognize!).map((f) => `- [ ] ${f}`).join('\n')}
`
}).join('\n')}
## Sin texto "Cómo reconocerlo" todavía (${without.length})

${without.map((p) => p.name).join(', ')}.
`
writeFileSync(new URL('../referencia/reconocer-por-confirmar.md', import.meta.url), md)
console.log(`Por confirmar: ${pending.length} · sin texto: ${without.length}`)
