// Capturas de la pantalla Explorar (Fase 2) con Microsoft Edge sin ventana.
//
// Uso (con el servidor de la app corriendo, por ejemplo `npm run dev`):
//   node scripts/capture-map.ts [dirección] [carpeta] [estados]
//   [estados] (opcional): lista separada por comas, por ejemplo "lugar/plaza-vea,fantasma".
//   Un estado que empieza con # es una dirección completa (otra pantalla), por ejemplo
//   "#practicar/escalera/medio/11".
//   Un estado puede llevar nombre ("nombre=estado") y pasos separados por ">": cada paso
//   aprieta el primer botón cuyo texto lo contiene (o cuyo aria-label es igual), "@opcion" elige la primera opción y "@mapa" toca el centro del mapa. Ejemplo:
//   "leccion-4-fin=#aprender/4>Siguiente: 3>Verdadero>Comprobar>Siguiente".
//   "@cursor:<css>" pasa el mouse sobre ese elemento (vista previa de un lugar),
//   "@rueda:-300" gira la rueda del mouse en el centro del mapa (acercar),
//   "@lecciones:ovalo=3/horizontales=1" guarda avance de lecciones (aciertos de 3) y recarga,
//   "@foco:texto" enfoca el primer botón con ese texto (como con el teclado), y
//   "@cuadros:N:ms" saca N cuadros cada ms milisegundos (nombre-ancho-01.png…), para armar
//   un GIF de una animación; si es el primer paso, empieza apenas carga la página.
//   por defecto: http://localhost:5173 y referencia/maqueta
//
// Controla Edge con su "protocolo de depuración" (el mismo que usan las
// herramientas de desarrollador) para pedir un tamaño de pantalla EXACTO:
// 390 px (celular) y 1280 px (escritorio), con densidad 2x para que se lea nítido.
// No necesita librerías: Node ya trae WebSocket.

import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const BASE = process.argv[2] ?? 'http://localhost:5173'
const OUT = resolve(process.argv[3] ?? 'referencia/maqueta')
const PORT = 9333
// Vistas: nombre del archivo → estado de Explorar (ver los enlaces en src/App.tsx).
const VIEWS: [string, string][] = [
  ['calle-pizarro', 'calle/pizarro'],
  ['lugar-catedral', 'lugar/catedral-de-trujillo'],
  ['esquina-pizarro-junin', 'esquina/junin-pizarro'],
  ['modo-fantasma', 'fantasma'],
  ['perspectiva-norte', 'perspectiva/norte'],
  ['perspectiva-av-el-ejercito', 'perspectiva/av-el-ejercito'],
]
// Si se pasan estados por la línea de comandos, se capturan esos en lugar de la lista.
const custom = process.argv[4]?.split(',').map((spec): [string, string] => {
  // El nombre va antes del PRIMER "=" (un selector puede llevar más "=" adentro).
  const eq = spec.indexOf('=')
  const named = eq > 0 && !spec.slice(0, eq).includes('>')
  const [name, state] = named ? [spec.slice(0, eq), spec.slice(eq + 1)] : [spec.split('>')[0].replace(/^#/, '').replaceAll('/', '-'), spec]
  return [name, state]
})
const SHOTS = custom ?? VIEWS
const SIZES = [
  { width: 390, height: 844, mobile: true },
  { width: 1280, height: 800, mobile: false },
]

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
mkdirSync(OUT, { recursive: true })
const profile = mkdtempSync(join(tmpdir(), 'intramuros-edge-'))
const edge = spawn(EDGE, [
  '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run',
  `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, 'about:blank',
])

try {
  // Espera a que Edge abra su puerto de depuración y toma la pestaña.
  let wsUrl = ''
  for (let i = 0; i < 50 && !wsUrl; i++) {
    try {
      const tabs = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()) as { type: string; webSocketDebuggerUrl: string }[]
      wsUrl = tabs.find((t) => t.type === 'page')?.webSocketDebuggerUrl ?? ''
    } catch {
      await wait(200)
    }
  }
  if (!wsUrl) throw new Error('Edge no respondió')

  const ws = new WebSocket(wsUrl)
  await new Promise((r) => ws.addEventListener('open', r, { once: true }))
  let nextId = 1
  const pending = new Map<number, (result: Record<string, unknown>) => void>()
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(String(ev.data))
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)!(msg.result ?? {})
      pending.delete(msg.id)
    }
  })
  const send = (method: string, params: Record<string, unknown> = {}) =>
    new Promise<Record<string, unknown>>((r) => {
      const id = nextId++
      pending.set(id, r)
      ws.send(JSON.stringify({ id, method, params }))
    })

  // Sin ventana, la página no tiene el foco: así igual reacciona a .focus() (paso @foco).
  await send('Emulation.setFocusEmulationEnabled', { enabled: true })
  for (const size of SIZES) {
    await send('Emulation.setDeviceMetricsOverride', {
      width: size.width, height: size.height, deviceScaleFactor: 2, mobile: size.mobile,
    })
    for (const [name, state] of SHOTS) {
      await send('Page.navigate', { url: 'about:blank' })
      // Borra lo guardado (perspectiva y capas) para que cada vista empiece igual.
      await send('Storage.clearDataForOrigin', { origin: new URL(BASE).origin, storageTypes: 'local_storage' })
      const [address, ...steps] = state.split('>')
      await send('Page.navigate', { url: address.startsWith('#') ? `${BASE}/${address}` : `${BASE}/#explorar/${address}` })
      // Tiempo para que cargue, dibuje y termine las animaciones (salvo si se filman).
      await wait(steps[0]?.startsWith('@cuadros') ? 250 : 2500)
      let frame = 0
      for (const step of steps) {
        if (step.startsWith('@cuadros:')) {
          const [count, every] = step.slice(9).split(':').map(Number)
          for (let i = 0; i < count; i++) {
            const t0 = Date.now()
            const shot = await send('Page.captureScreenshot', { format: 'png' })
            frame++
            writeFileSync(join(OUT, `${name}-${size.width}-${String(frame).padStart(2, '0')}.png`), Buffer.from(String(shot.data), 'base64'))
            await wait(Math.max(0, every - (Date.now() - t0)))
          }
          continue
        }
        if (step.startsWith('@lecciones:')) {
          // Simula avance en Aprender: "@lecciones:ovalo=3/horizontales=1" (aciertos de 3) y recarga.
          const lessons = Object.fromEntries(step.slice(11).split('/').map((kv) => {
            const [id, ok] = kv.split('=')
            return [id, { firstDoneAt: '2026-01-01T00:00:00.000Z', lastDoneAt: '2026-01-01T00:00:00.000Z', bestCorrect: Number(ok), total: 3 }]
          }))
          const json = JSON.stringify({ state: { version: 2, attempts: [], lessons }, version: 2 })
          await send('Runtime.evaluate', { expression: `localStorage.setItem('intramuros-progreso', ${JSON.stringify(json)}); location.reload()` })
          await wait(2500)
          continue
        }
        if (step.startsWith('@foco:')) {
          await send('Runtime.evaluate', { expression: `[...document.querySelectorAll('button')].find((x) => x.textContent.includes(${JSON.stringify(step.slice(6))}))?.focus()` })
        } else if (step === '@opcion') {
          // Elige la primera opción de la pregunta.
          await send('Runtime.evaluate', { expression: `document.querySelector('[role="radio"]:not([disabled])')?.click()` })
        } else if (step.startsWith('@sel:')) {
          // Hace clic en el primer elemento que cumple el selector (ej.: @sel:summary abre la leyenda).
          await send('Runtime.evaluate', { expression: `document.querySelector(${JSON.stringify(step.slice(5))})?.click()` })
        } else if (step.startsWith('@info:')) {
          // Muestra en la consola el resultado de una expresión (para revisar la página).
          const r = await send('Runtime.evaluate', { expression: decodeURIComponent(step.slice(6)), returnByValue: true }) // (comas y > se escriben %2C y %3E)
          console.log(`ℹ️ ${name}: ${JSON.stringify((r.result as { value: unknown }).value)}`)
        } else if (step.startsWith('@cursor:')) {
          // Pasa el mouse sobre el primer elemento que cumple el selector (ej.: el ícono de un lugar).
          const r = await send('Runtime.evaluate', { expression: `(() => { const e = document.querySelector(${JSON.stringify(step.slice(8))}); if (!e) return null; const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2] })()`, returnByValue: true })
          const at = (r.result as { value: [number, number] | null }).value
          if (!at) console.log(`⚠️ ${name}: no encontré "${step.slice(8)}"`)
          else for (const dx of [-6, 0]) await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at[0] + dx, y: at[1] })
        } else if (step.startsWith('@rueda:')) {
          // Gira la rueda del mouse en el centro del mapa (negativo: acercar).
          const r = await send('Runtime.evaluate', { expression: `(() => { const b = document.querySelector('[role="application"]').getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2] })()`, returnByValue: true })
          const [x, y] = (r.result as { value: [number, number] }).value
          await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: Number(step.slice(7)) })
          await wait(600)
        } else if (step === '@mapa') {
          // Toca el centro del mapa (como un dedo: apretar y soltar).
          const r = await send('Runtime.evaluate', { expression: `(() => { const b = document.querySelector('section[aria-label="Mapa"], [role="application"]').getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2] })()`, returnByValue: true })
          const [x, y] = (r.result as { value: [number, number] }).value
          for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 })
        } else {
          const r = await send('Runtime.evaluate', {
            expression: `(() => { const b = [...document.querySelectorAll('button')].find((x) => !x.disabled && (x.textContent.includes(${JSON.stringify(step)}) || x.getAttribute('aria-label') === ${JSON.stringify(step)})); if (b) b.click(); return !!b })()`,
            returnByValue: true,
          })
          if (!(r.result as { value: boolean }).value) console.log(`⚠️ ${name}: no encontré el botón "${step}"`)
        }
        await wait(900)
      }
      if (frame > 0) {
        console.log(`✅ ${name}-${size.width}: ${frame} cuadros`)
        continue
      }
      const shot = await send('Page.captureScreenshot', { format: 'png' })
      const file = join(OUT, `${name}-${size.width}.png`)
      writeFileSync(file, Buffer.from(String(shot.data), 'base64'))
      console.log(`✅ ${file}`)
    }
  }
  ws.close()
} finally {
  edge.kill()
  await wait(500)
  rmSync(profile, { recursive: true, force: true })
}
