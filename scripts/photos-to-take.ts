// Lista de FOTOS POR TOMAR (Fase 5, Paso B, punto 7).
// Uso: node scripts/photos-to-take.ts  →  referencia/fotos-por-tomar.md
//
// Para cada lugar o punto de referencia que todavía no tiene foto (src/data/photos.ts): desde dónde
// tomarla (la vereda de enfrente de su entrada, o la calle más cercana), la esquina más cómoda y el
// nombre EXACTO del archivo para `npm run fotos:propias`. Con su enlace de Street View para ver el
// lugar antes de ir.

import { writeFileSync } from 'node:fs'
import { CATEGORY_LABELS } from '../src/components/categories.ts'
import { photos } from '../src/data/photos.ts'
import { quizCtx } from '../src/logic/appModel.ts'
import { cornerName } from '../src/logic/explore.ts'
import { addressName, blockSides, entranceSide } from '../src/logic/placeCard.ts'
import { streetViewLink } from '../src/logic/streetView.ts'
import { NO_PICK } from './photo-picks.ts'

const { data } = quizCtx
const streetName = (id: string) => addressName(data.streets.find((s) => s.id === id)!)
const corner = (id: string) => data.intersections.find((c) => c.id === id)!
const dist2 = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => (a.lat - b.lat) ** 2 + (a.lon - b.lon) ** 2

const entries: string[] = []
let count = 0
// PRIMERO (Fase 6, Paso B): el Mercado Central entra a "¿Qué lugares conoces?" del recorrido
// guiado apenas tenga foto.
const FIRST: Record<string, string> = {
  'mercado-central': 'PRIORIDAD: con su foto entra a "¿Qué lugares conoces?" del recorrido guiado.',
}
const places = [
  ...data.landmarks.map((l) => ({ id: l.id, name: l.name, label: CATEGORY_LABELS[l.category], at: l, landmark: true })),
  ...(data.referencePoints ?? []).map((r) => ({ id: r.id, name: r.name, label: 'Punto de referencia', at: r, landmark: false })),
].sort((a, b) => Number(b.id in FIRST) - Number(a.id in FIRST))
for (const p of places) {
  if (photos[p.id]) continue
  count++
  const lines = [`### ${count}. ${p.name} (${p.label.toLowerCase()})`, '', ...(FIRST[p.id] ? [`- **${FIRST[p.id]}**`] : []), `- Archivo: \`referencia/fotos-propias/${p.id}.jpg\``]
  if (p.landmark && p.at && 'streets' in p.at && (p.at as { category: string }).category === 'walk') {
    lines.push('- Desde dónde: parada en medio del paseo, mirando a lo largo de la calle (que se vean los adoquines y las casonas).')
  } else if (p.landmark) {
    const door = entranceSide(quizCtx, p.id)
    const side = door?.side ?? blockSides(quizCtx, p.id)[0]
    if (side) {
      const [a, b] = side.corners
      const near = dist2(corner(a), p.at) <= dist2(corner(b), p.at) ? a : b
      lines.push(
        `- Desde dónde: la vereda de ENFRENTE de ${streetName(side.streetId)}, entre ${cornerName(a, data)} y ${cornerName(b, data)}, ` +
          `mirando de frente ${(p.at as { category?: string }).category === 'square' ? 'a la plaza' : 'a la fachada'}${door ? ' (ahí está su entrada)' : ' (es el lado más cercano a su centro; confirma que sea la entrada)'}.`,
        `- Si no entra completa: retrocede hacia la esquina ${cornerName(near, data)} y tómala en diagonal.`,
      )
    }
  } else {
    lines.push('- Desde dónde: desde la calle más cercana, de modo que se vea el edificio entero (el enlace de Street View te deja en ese punto).')
  }
  const sv = streetViewLink(quizCtx, p.id)
  if (sv) lines.push(`- Míralo antes en Street View: ${sv}`)
  if (NO_PICK[p.id]) lines.push(`- Ya hay fotos libres, pero ninguna sirve: ${NO_PICK[p.id]}`)
  entries.push(lines.join('\n'))
}

writeFileSync(new URL('../referencia/fotos-por-tomar.md', import.meta.url), `# Fotos por tomar (Fase 5, Paso B)

Archivo GENERADO por \`node scripts/photos-to-take.ts\`. Son los ${count} lugares que todavía no tienen foto.

## Cómo tomarlas

1. De día (media mañana o media tarde, con sol de costado), con el celular HORIZONTAL.
2. La fachada completa, de frente, desde la vereda de enfrente. Sin personas delante (espera a que pasen) y,
   si se puede, sin autos tapando la entrada.
3. No hace falta quitar la ubicación del celular: \`npm run fotos:propias\` borra la ubicación (GPS), la fecha,
   el modelo del teléfono y todos los demás datos internos antes de publicarla.
4. Guarda cada foto con el nombre EXACTO de la lista (en minúsculas, con guiones) en
   \`referencia/fotos-propias/\` y corre \`npm run fotos:propias\`. El crédito será "Foto: Camila Moreno".

## Lista

${entries.join('\n\n')}
`)
console.log(`Escrito referencia/fotos-por-tomar.md (${count} lugares sin foto).`)
