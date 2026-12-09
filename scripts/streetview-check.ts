// Revisión del botón "Ver en Street View" (Fase 5, Paso B).
// Uso: node scripts/streetview-check.ts [id,id,... | todos]  →  referencia/maqueta/fase-5b/streetview/<id>.jpg
//
// Abre el enlace de Street View de cada lugar en Edge (sin ventana) y saca una captura, para mirar si
// la vista queda frente a la fachada correcta. Además dice si Google encontró imágenes en ese punto
// ("sin panorama" = Google no tiene fotos ahí: conviene pararse en la esquina, ver
// FROM_CORNER en src/logic/streetView.ts). Solo se envían las coordenadas del lugar (públicas).

import { mkdirSync, writeFileSync } from 'node:fs'
import { quizCtx } from '../src/logic/appModel.ts'
import { streetViewSpot, streetViewUrl } from '../src/logic/streetView.ts'
import { openEdge, wait } from './edge.ts'

const arg = process.argv[2] ?? 'iglesia-santo-domingo,catedral-de-trujillo,casa-de-la-emancipacion,teatro-san-juan,estadio-mansiche'
const ids = arg === 'todos' ? [...quizCtx.data.landmarks, ...(quizCtx.data.referencePoints ?? [])].map((p) => p.id) : arg.split(',')
const OUT = new URL('../referencia/maqueta/fase-5b/streetview/', import.meta.url)
mkdirSync(OUT, { recursive: true })

const missing: string[] = []
const edge = await openEdge({ gpu: true })
try {
  await edge.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false })
  await edge.send('Page.enable')
  // Calentamiento: la primera carga de Google Maps es más lenta y daba "sin panorama" por error.
  await edge.send('Page.navigate', { url: 'https://www.google.com/maps/@-8.1118,-79.0287,17z' })
  await wait(8000)
  for (const id of ids) {
    const spot = streetViewSpot(quizCtx, id)
    if (!spot) {
      console.log(`${id}: sin enlace`)
      continue
    }
    const url = streetViewUrl(spot)
    await edge.send('Page.navigate', { url })
    await wait(9000)
    // Si Google muestra un aviso de cookies, se rechaza (sin aceptar nada) y se espera de nuevo.
    const consent = await edge.evaluate<boolean>(`(() => { const b = [...document.querySelectorAll('button')].find((x) => /rechazar todo|reject all/i.test(x.textContent)); if (b) { b.click(); return true } return false })()`)
    if (consent) await wait(9000)
    const shot = await edge.send('Page.captureScreenshot', { format: 'jpeg', quality: 70 })
    writeFileSync(new URL(`${id}.jpg`, OUT), Buffer.from(String(shot.data), 'base64'))
    // Con panorama, Google pone su identificador en la dirección (…!1s<id>…).
    const found = /!1s[A-Za-z0-9_-]{10,}/.test(await edge.evaluate<string>('location.href'))
    if (!found) missing.push(id)
    console.log(`${id}: ${found ? 'con panorama' : 'SIN PANORAMA'} · ${spot.how}, mira a ${Math.round(spot.heading)}° · ${url}`)
  }
} finally {
  edge.close()
}
console.log(`\nSin panorama en el punto calculado (${missing.length}): ${missing.join(', ') || 'ninguno'}`)
