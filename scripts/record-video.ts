// Grabación de recorridos de uso (Parte 3 del encargo posterior a la Fase 6), para que el mentor
// los analice. NO cambia la app: la usa como una persona, a ritmo humano, y graba.
//
// Sin librerías nuevas: controla Microsoft Edge sin ventana con su protocolo de depuración (como
// scripts/capture-map.ts).
// 1. Mientras "la persona" usa la app, Edge manda cada cuadro de la pantalla (screencast).
// 2. Al terminar, otra pestaña de Edge vuelve a dibujar esos cuadros en un lienzo, con sus tiempos
//    reales, y los graba en .webm con su grabador interno (MediaRecorder). Abajo de cada cuadro,
//    una franja con el número de paso y la acción.
// Los toques se ven con un círculo que dibuja un pequeño script agregado a la página (solo en esta
// grabación); en la compu se dibuja también el puntero del mouse.
// Para cada paso: captura numerada, tiempo de respuesta de la app (primer cambio en la pantalla y
// pantalla quieta) y avisos o errores de la consola → referencia/video/<recorrido>/pasos.md.
//
// Uso (con `npm run dev` corriendo): node scripts/record-video.ts [A,B,C,D,E] [dirección]

import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { quizCtx } from '../src/logic/appModel.ts'
import { LESSONS } from '../src/logic/lessons.ts'
import { lessonQuestions } from '../src/logic/lessonQuestions.ts'
import { buildSession } from '../src/logic/questions/engine.ts'
import type { Question } from '../src/logic/questions/types.ts'
import { buildTour, tourQuestion, tourSeed } from '../src/logic/tour.ts'

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const WHICH = (process.argv[2] ?? 'A,B,C,D,E').split(',')
const BASE = process.argv[3] ?? 'http://localhost:5173'
// Carpeta de salida: referencia/video, o la que se pida con OUT (por ejemplo, OUT=referencia/video/v2).
const OUT = resolve(process.env.OUT ?? 'referencia/video')
const PORT = 9341
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const slug = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)

// ── Protocolo de depuración (CDP) ───────────────────────────────────
type Msg = { id?: number; method?: string; params?: any; result?: any; error?: any; sessionId?: string }
class Cdp {
  private ws: WebSocket
  private next = 1
  private pending = new Map<number, (m: Msg) => void>()
  private listeners: ((m: Msg) => void)[] = []
  constructor(url: string) {
    this.ws = new WebSocket(url)
    this.ws.onmessage = (e) => {
      const m: Msg = JSON.parse(String(e.data))
      if (m.id && this.pending.has(m.id)) {
        this.pending.get(m.id)!(m)
        this.pending.delete(m.id)
      } else for (const l of this.listeners) l(m)
    }
  }
  open = () => new Promise<void>((r) => (this.ws.onopen = () => r()))
  on(fn: (m: Msg) => void) {
    this.listeners.push(fn)
  }
  send(method: string, params: any = {}, sessionId?: string): Promise<any> {
    const id = this.next++
    this.ws.send(JSON.stringify({ id, method, params, sessionId }))
    return new Promise((res, rej) => this.pending.set(id, (m) => (m.error ? rej(new Error(`${method}: ${m.error.message}`)) : res(m.result))))
  }
  close = () => this.ws.close()
}

async function launchEdge(extra: string[] = []) {
  const profile = mkdtempSync(join(tmpdir(), 'intramuros-video-'))
  const edge = spawn(EDGE, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--mute-audio',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, ...extra, 'about:blank',
  ], { stdio: 'ignore' })
  let url = ''
  for (let i = 0; i < 50 && !url; i++) {
    await wait(200)
    url = await fetch(`http://127.0.0.1:${PORT}/json/version`).then((r) => r.json()).then((j: any) => j.webSocketDebuggerUrl).catch(() => '')
  }
  const cdp = new Cdp(url)
  await cdp.open()
  return {
    cdp,
    async close() {
      cdp.close()
      edge.kill()
      await wait(800)
      try { rmSync(profile, { recursive: true, force: true }) } catch { /* Edge puede tardar en soltar la carpeta */ }
    },
  }
}

// ── Lo que se agrega a la página grabada: toques visibles, puntero y medidor de cambios ──
const PAGE_HELPERS = `(() => {
  if (window.__rec) return; window.__rec = true;
  window.__muts = [];
  const mine = (n) => { for (let e = n && (n.nodeType === 1 ? n : n.parentElement); e; e = e.parentElement) if (e.hasAttribute && e.hasAttribute('data-rec')) return true; return false; };
  new MutationObserver((rs) => { if (rs.some((r) => !mine(r.target))) window.__muts.push(performance.now()); })
    .observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
  const layer = () => {
    let l = document.getElementById('__rec_layer');
    if (!l) { l = document.createElement('div'); l.id = '__rec_layer'; l.setAttribute('data-rec', '');
      l.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647';
      document.documentElement.appendChild(l); }
    return l;
  };
  const dot = (x, y, big) => {
    const d = document.createElement('div'); d.setAttribute('data-rec', '');
    const s = big ? 46 : 30;
    d.style.cssText = 'position:fixed;left:' + (x - s / 2) + 'px;top:' + (y - s / 2) + 'px;width:' + s + 'px;height:' + s + 'px;border-radius:50%;background:rgba(30,30,30,.28);border:3px solid rgba(255,255,255,.9);box-shadow:0 0 0 2px rgba(30,30,30,.5);transition:opacity .5s, transform .5s';
    layer().appendChild(d);
    setTimeout(() => { d.style.opacity = '0'; d.style.transform = 'scale(1.5)'; }, 350);
    setTimeout(() => d.remove(), 900);
  };
  addEventListener('pointerdown', (e) => dot(e.clientX, e.clientY, e.pointerType !== 'mouse'), true);
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') {
      let c = document.getElementById('__rec_cursor');
      if (!c) { c = document.createElement('div'); c.id = '__rec_cursor'; c.setAttribute('data-rec', '');
        c.innerHTML = '<svg width="22" height="28" viewBox="0 0 22 28"><path d="M2 2 L2 22 L7.5 17 L11 25 L14.5 23.5 L11 15.8 L18.5 15.8 Z" fill="#fff" stroke="#111" stroke-width="1.8" stroke-linejoin="round"/></svg>';
        c.style.cssText = 'position:fixed;left:0;top:0;pointer-events:none'; layer().appendChild(c); }
      c.style.transform = 'translate(' + (e.clientX - 2) + 'px,' + (e.clientY - 2) + 'px)';
    } else if (e.buttons) dot(e.clientX, e.clientY, false);
  }, true);
})()`

/** Busca el elemento que una persona tocaría: un botón (o similar) con ese texto o esa etiqueta. Si no se ve, lo trae a la vista (desplazando suave). */
const FIND = `(q, exact, within) => {
  const norm = (s) => (s || '').replace(/\\s+/g, ' ').trim().toLowerCase();
  const want = norm(q);
  const root = within ? document.querySelector(within) : document;
  if (!root) return null;
  const sel = 'button, a, [role=button], [role=radio], [role=menuitemradio], [role=option], [role=switch], label, input, summary';
  const all = [...root.querySelectorAll(sel)].filter((e) => { const r = e.getBoundingClientRect(); const st = getComputedStyle(e); return r.width > 2 && r.height > 2 && st.visibility !== 'hidden' && st.display !== 'none' && !e.closest('[aria-hidden=true]') && !e.closest('[inert]'); });
  const text = (e) => norm(e.getAttribute('aria-label')) + ' | ' + norm(e.innerText || e.value);
  let el = all.find((e) => norm(e.getAttribute('aria-label')) === want || norm(e.innerText) === want);
  if (!el && !exact) el = all.find((e) => text(e).includes(want));
  if (!el) return null;
  const b = el.getBoundingClientRect();
  // Se ve de verdad si lo que hay en su centro es él (no lo tapa el borde de un panel ni un botón fijo).
  const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
  const offscreen = b.top < 0 || b.bottom > innerHeight || !hit || !(el.contains(hit) || hit.contains(el));
  if (offscreen) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  return { x: b.left + b.width / 2, y: b.top + b.height / 2, offscreen };
}`

// ── Respuestas: las preguntas se rearman aquí con los mismos datos y semillas que la app ──
const ORACLE: Question[] = []
const addTour = (known: string[]) => {
  for (const order of [known, [...known].reverse()]) {
    const tour = buildTour(quizCtx, order)
    for (const n of tour.questionAfter) for (let leg = 0; leg < tour.legs.length; leg++) {
      const q = tourQuestion(quizCtx, tour, n, tourSeed(order) + leg + 1)
      if (q) ORACLE.push(q)
    }
  }
}
/** Las lecciones sortean sus 3 preguntas: se arma un montón grande de las posibles (mismo enunciado = misma respuesta). */
const addLesson = (n: number) => {
  const lesson = LESSONS.find((l) => l.number === n)!
  for (let seed = 0; seed < 400; seed++) ORACLE.push(...lessonQuestions(quizCtx, lesson, seed))
}

interface ScreenQuestion { prompt: string; options: string[]; tf: boolean; map: boolean; order: boolean; photo?: string }
function oracle(sq: ScreenQuestion): Question | undefined {
  const norm = (s: string) => s.replace(/\s+/g, ' ').trim()
  const answerOf = (q: Question) => (q.body.mode === 'choice' ? norm(q.body.options.find((o) => o.id === (q.body as { answer: string }).answer)!.label) : JSON.stringify((q.body as { answer: unknown }).answer))
  const right = (q: Question) => q.body.mode !== 'choice' || sq.options.includes(answerOf(q))
  const all = ORACLE.filter((q) => typeof q?.prompt === 'string' && norm(q.prompt) === norm(sq.prompt) && right(q) && (!sq.photo || !q.photo || q.photo === sq.photo))
  // Si el mismo enunciado sirve para respuestas distintas ("¿Cómo se llama la calle resaltada?"), no se sabe cuál es.
  return new Set(all.map(answerOf)).size === 1 ? all[0] : undefined
}

/** Lo que se desplaza bajo un punto de la pantalla (o la página). */
const scroller = (p: { x: number; y: number }) =>
  `((x, y) => { let e = document.elementFromPoint(x, y); while (e && e !== document.body && e !== document.documentElement) { const st = getComputedStyle(e); if (/(auto|scroll)/.test(st.overflowY) && e.scrollHeight > e.clientHeight + 2) return e; e = e.parentElement; } return document.scrollingElement; })(${p.x}, ${p.y})`

// ── Un recorrido ────────────────────────────────────────────────────
interface Step { n: number; screen: string; action: string; first: number | null; settle: number | null; console: string[]; shot: string; at: number }

class Recording {
  steps: Step[] = []
  frames: { file: string; t: number }[] = []
  captions: { t: number; text: string }[] = []
  private logs: string[] = []
  private session = ''
  private mouse = { x: 640, y: 400 }
  private t0 = 0
  private dir = ''
  private frameDir = ''
  private lastFrame = 0
  private cdp: Cdp
  name: string
  title: string
  size: { width: number; height: number; mobile: boolean; scale: number }
  constructor(cdp: Cdp, name: string, title: string, size: { width: number; height: number; mobile: boolean; scale: number }) {
    this.cdp = cdp
    this.name = name
    this.title = title
    this.size = size
  }

  async start(path: string) {
    this.dir = join(OUT, this.name)
    rmSync(this.dir, { recursive: true, force: true })
    mkdirSync(join(this.dir, 'capturas'), { recursive: true })
    this.frameDir = mkdtempSync(join(tmpdir(), 'intramuros-frames-'))
    const { targetId } = await this.cdp.send('Target.createTarget', { url: 'about:blank' })
    const { sessionId } = await this.cdp.send('Target.attachToTarget', { targetId, flatten: true })
    this.session = sessionId
    const s = (m: string, p: any = {}) => this.cdp.send(m, p, sessionId)
    this.cdp.on((m) => {
      if (m.sessionId !== this.session) return
      if (m.method === 'Page.screencastFrame') {
        s('Page.screencastFrameAck', { sessionId: m.params.sessionId }).catch(() => {})
        const t = m.params.metadata.timestamp as number
        if (!this.t0) this.t0 = t
        // Como mucho 20 cuadros por segundo (alcanza para ver gestos y animaciones).
        if (t - this.lastFrame < 0.05) return
        this.lastFrame = t
        const file = `${String(this.frames.length).padStart(5, '0')}.jpg`
        writeFileSync(join(this.frameDir, file), Buffer.from(m.params.data, 'base64'))
        this.frames.push({ file, t: t - this.t0 })
      } else if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning', 'assert'].includes(m.params.type)) {
        // React escribe "…key, `%s`…" y el dato aparte: se rellena para saber cuál fue.
        const [fmt, ...rest] = m.params.args.map((a: any) => String(a.value ?? a.description ?? ''))
        const text = (fmt ?? '').replace(/%[sdo]/g, () => rest.shift() ?? '') + (rest.length ? ' ' + rest.join(' ') : '')
        this.logs.push(`${m.params.type === 'warning' ? 'aviso' : 'error'}: ${text.replace(/\s+/g, ' ').slice(0, 300)}`)
      } else if (m.method === 'Runtime.exceptionThrown') {
        this.logs.push(`error: ${(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text).split('\n')[0].slice(0, 220)}`)
      } else if (m.method === 'Log.entryAdded' && ['error', 'warning'].includes(m.params.entry.level)) {
        this.logs.push(`${m.params.entry.level === 'warning' ? 'aviso' : 'error'} (${m.params.entry.source}): ${m.params.entry.text.slice(0, 220)}`)
      }
    })
    await s('Page.enable')
    await s('Runtime.enable')
    await s('Log.enable')
    await s('Emulation.setDeviceMetricsOverride', { width: this.size.width, height: this.size.height, deviceScaleFactor: this.size.scale, mobile: this.size.mobile })
    if (this.size.mobile) await s('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
    await s('Page.addScriptToEvaluateOnNewDocument', { source: PAGE_HELPERS })
    await s('Page.startScreencast', { format: 'jpeg', quality: 72, maxWidth: Math.round(this.size.width * Math.min(this.size.scale, 1.5)), maxHeight: Math.round(this.size.height * Math.min(this.size.scale, 1.5)) })
    await this.step(`Abre ${path === '/' ? 'la portada' : path}`, async () => {
      await s('Page.navigate', { url: BASE + path })
    }, 2200)
  }

  private s = (m: string, p: any = {}) => this.cdp.send(m, p, this.session)
  eval = async <T = any>(expr: string): Promise<T> => {
    const r = await this.s('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
    return r.result.value
  }
  private now = () => this.frames.length ? this.frames[this.frames.length - 1].t : 0

  /** Un paso: hace la acción, mide cuánto tarda la app en reaccionar, espera como una persona y saca una captura. */
  async step(action: string, act: () => Promise<void>, pause = 1400) {
    const n = this.steps.length + 1
    this.captions.push({ t: this.wallSinceStart(), text: `${n} · ${action}` })
    this.logs = []
    await this.eval('window.__rec_ready = true').catch(() => {})
    this.pressT = null
    const tAct = await this.eval<number>('performance.now()').catch(() => 0)
    await act()
    // Se mide desde el momento del toque o del clic (no desde que el mouse empezó a moverse).
    const t0 = this.pressT ?? tAct
    let first: number | null = null
    let settle: number | null = null
    const started = Date.now()
    for (;;) {
      await wait(100)
      const m = await this.eval<[number | null, number | null, number]>(`(() => { const m = (window.__muts || []).filter((t) => t >= ${t0}); return [m[0] ?? null, m.at(-1) ?? null, performance.now()] })()`).catch(() => [null, null, 0] as [null, null, number])
      // (Si la acción cargó otra página, performance.now() empieza de nuevo: se mide desde su carga.)
      first = m[0] !== null ? Math.round(m[0] - t0) : first
      settle = m[1] !== null ? Math.round(m[1] - t0) : settle
      const quietFor = m[1] !== null ? m[2] - m[1] : m[2] - t0
      if ((quietFor > 600 && Date.now() - started > 300) || Date.now() - started > 9000) break
    }
    await wait(pause)
    const screen = await this.eval<string>(`(location.hash || '#') + ' · ' + ((document.querySelector('main h1, main h2, h1, h2')?.innerText || document.title || '').replace(/\\s+/g, ' ').slice(0, 60))`).catch(() => '')
    const shot = `${String(n).padStart(2, '0')}-${slug(action)}.png`
    const img = await this.s('Page.captureScreenshot', { format: 'png' })
    writeFileSync(join(this.dir, 'capturas', shot), Buffer.from(img.data, 'base64'))
    this.steps.push({ n, screen, action, first, settle, console: [...this.logs], shot, at: this.wallSinceStart() })
    console.log(`  ${n}. ${action} → ${first ?? '–'} / ${settle ?? '–'} ms${this.logs.length ? ` (${this.logs.length} en consola)` : ''}`)
  }
  private wallStart = Date.now()
  private wallSinceStart = () => (Date.now() - this.wallStart) / 1000

  // ── Gestos ──
  private async where(q: string, exact = false, within?: string): Promise<{ x: number; y: number } | null> {
    const call = `(${FIND})(${JSON.stringify(q)}, ${exact}, ${JSON.stringify(within ?? null)})`
    let found = await this.eval<{ x: number; y: number; offscreen: boolean } | null>(call)
    if (found?.offscreen) {
      await wait(900)
      found = await this.eval(call)
    }
    return found
  }
  async has(q: string, exact = false, within?: string) {
    const found = await this.eval<{ offscreen: boolean } | null>(`(${FIND.replace("if (offscreen) el.scrollIntoView({ behavior: 'smooth', block: 'center' });", '')})(${JSON.stringify(q)}, ${exact}, ${JSON.stringify(within ?? null)})`)
    return !!found && !found.offscreen
  }
  /** Momento (reloj de la página) en que el dedo o el botón del mouse bajó, para medir desde ahí. */
  private pressT: number | null = null
  async tapAt(x: number, y: number) {
    const mark = async () => { this.pressT ??= await this.eval<number>('performance.now()').catch(() => null) }
    if (this.size.mobile) {
      await mark()
      await this.s('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, radiusX: 8, radiusY: 8 }] })
      await wait(90)
      await this.s('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    } else {
      await this.moveMouse(x, y)
      await mark()
      await this.s('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 })
      await wait(80)
      await this.s('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 })
    }
  }
  async moveMouse(x: number, y: number, ms = 450) {
    const from = { ...this.mouse }
    const steps = Math.max(6, Math.round(ms / 30))
    for (let i = 1; i <= steps; i++) {
      const k = i / steps
      const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2
      await this.s('Input.dispatchMouseEvent', { type: 'mouseMoved', x: from.x + (x - from.x) * e, y: from.y + (y - from.y) * e })
      await wait(ms / steps)
    }
    this.mouse = { x, y }
  }
  async tap(q: string, action = `Toca «${q}»`, opts: { exact?: boolean; within?: string; pause?: number } = {}) {
    const p = await this.where(q, opts.exact, opts.within)
    if (!p) throw new Error(`No encontré «${q}»`)
    await this.step(action, () => this.tapAt(p.x, p.y), opts.pause)
  }
  async tapIf(q: string, action?: string, opts: { exact?: boolean; within?: string; pause?: number } = {}) {
    if (!(await this.where(q, opts.exact, opts.within))) return false
    await this.tap(q, action, opts)
    return true
  }
  async type(text: string, action: string) {
    await this.step(action, async () => {
      for (const ch of text) {
        await this.s('Input.insertText', { text: ch })
        await wait(160)
      }
    })
  }
  /** ¿Lo que se desplaza en ese punto ya llegó al final? */
  async atEnd(p: { x: number; y: number }) {
    return this.eval<boolean>(`(() => { const e = ${scroller(p)}; return e.scrollTop + e.clientHeight >= e.scrollHeight - 4 })()`)
  }
  async scroll(action: string, dy: number, at?: { x: number; y: number }) {
    const p = at ?? { x: this.size.width / 2, y: this.size.height * 0.7 }
    const SCROLLER = scroller(p)
    const pos = () => this.eval<number>(`${SCROLLER}.scrollTop`)
    await this.step(action, async () => {
      const before = await pos()
      if (this.size.mobile) {
        // Arrastrar con el dedo (hacia arriba para bajar), en tramos de como mucho 45 % de la pantalla.
        const chunk = this.size.height * 0.45
        for (let left = Math.abs(dy); left > 0; left -= chunk) {
          const d = Math.min(chunk, left) * Math.sign(dy)
          const y0 = d > 0 ? Math.max(p.y, d + 60) : Math.min(p.y, this.size.height + d - 60)
          await this.s('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: y0, radiusX: 8, radiusY: 8 }] })
          const steps = 14
          for (let i = 1; i <= steps; i++) {
            await wait(28)
            await this.s('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: p.x, y: y0 - d * (i / steps), radiusX: 8, radiusY: 8 }] })
          }
          await wait(120)
          await this.s('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
          await wait(250)
        }
      } else {
        await this.moveMouse(p.x, p.y)
        const parts = Math.ceil(Math.abs(dy) / 100)
        for (let i = 0; i < parts; i++) {
          await this.s('Input.dispatchMouseEvent', { type: 'mouseWheel', x: p.x, y: p.y, deltaX: 0, deltaY: Math.sign(dy) * 100 })
          await wait(60)
        }
      }
      // Si el gesto no movió la página (pasa con Edge sin ventana), se desplaza suave desde adentro.
      if ((await pos()) === before) await this.eval(`${SCROLLER}.scrollBy({ top: ${dy}, behavior: 'smooth' })`)
    })
  }
  /** Girar el mapa con dos dedos (como en el celular). */
  async rotate(action: string, at: { x: number; y: number }, degrees = 50) {
    await this.step(action, async () => {
      const r = 70
      const pts = (a: number) => [0, Math.PI].map((o) => ({ x: at.x + r * Math.cos(a + o), y: at.y + r * Math.sin(a + o), radiusX: 8, radiusY: 8, id: o ? 2 : 1 }))
      await this.s('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(0) })
      const steps = 24
      for (let i = 1; i <= steps; i++) {
        await wait(40)
        await this.s('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts((degrees * Math.PI / 180) * (i / steps)) })
      }
      await wait(80)
      await this.s('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    }, 1600)
  }
  async pinch(action: string, at: { x: number; y: number }, scale: number) {
    await this.step(action, async () => {
      const pts = (r: number) => [-1, 1].map((sg) => ({ x: at.x + sg * r, y: at.y + sg * r * 0.3, radiusX: 8, radiusY: 8, id: sg > 0 ? 2 : 1 }))
      await this.s('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(50) })
      const steps = 20
      for (let i = 1; i <= steps; i++) {
        await wait(40)
        await this.s('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(50 * (1 + (scale - 1) * (i / steps))) })
      }
      await this.s('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    }, 1600)
  }
  async hover(selector: string, action: string) {
    const p = await this.eval<{ x: number; y: number } | null>(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 } })()`)
    if (!p) throw new Error(`No encontré ${selector}`)
    await this.step(action, () => this.moveMouse(p.x, p.y, 700), 2200)
  }
  /** Centro de un texto del mapa (por ejemplo, el nombre de una portada). */
  async mapText(text: string) {
    return this.eval<{ x: number; y: number; h: number } | null>(`(() => { const t = [...document.querySelectorAll('svg text')].find((e) => e.textContent.replace(/\\s+/g, ' ').trim() === ${JSON.stringify(text)}); if (!t) return null; const b = t.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, h: b.height } })()`)
  }
  async center(selector: string) {
    return this.eval<{ x: number; y: number } | null>(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 } })()`)
  }

  // ── Preguntas ──
  async screenQuestion(): Promise<ScreenQuestion | null> {
    return this.eval(`(() => {
      // Hay una pregunta sin responder si se ve el botón «Comprobar».
      const btn = [...document.querySelectorAll('button')].find((b) => b.innerText.trim() === 'Comprobar' && b.getBoundingClientRect().height > 0);
      if (!btn) return null;
      const h = [...document.querySelectorAll('h2')].find((e) => e.className.includes('text-lg'));
      const opts = [...document.querySelectorAll('[aria-label=Opciones] button')].map((b) => b.innerText.replace(/\\s+/g, ' ').trim());
      const tf = !!document.querySelector('[aria-label="Verdadero o falso"]');
      const order = !!document.querySelector('[aria-label^="Mover"]');
      // La foto de la pregunta (si hay): su archivo dice de qué lugar es.
      const img = [...document.querySelectorAll('img')].map((i) => (i.getAttribute('src') || '').match(/[/]fotos[/]([^/.]+)[.]/)).find(Boolean);
      return { prompt: (h ? h.innerText : '').replace(/\\s+/g, ' ').trim(), options: opts, tf, order, map: !opts.length && !tf && !order, photo: img ? img[1] : undefined };
    })()`)
  }
  /** Responde la pregunta en pantalla: bien (si se puede saber) o mal a propósito. */
  async answer(want: 'bien' | 'mal', next: string) {
    const sq = await this.screenQuestion()
    if (!sq) throw new Error('No hay pregunta en pantalla')
    const q = oracle(sq)
    if (!q) console.log('    (sin respuesta conocida)', JSON.stringify(sq).slice(0, 300))
    if (sq.options.length) {
      let label = sq.options[want === 'mal' ? 1 : 0]
      if (q?.body.mode === 'choice') {
        const right = q.body.options.find((o) => o.id === (q.body as { answer: string }).answer)!.label
        label = want === 'bien' ? right : sq.options.find((o) => o !== right)!
      }
      await this.tap(label, `Elige «${label}»${q ? (want === 'bien' ? ' (correcta)' : ' (incorrecta, a propósito)') : ' (sin saber cuál es la correcta)'}`, { within: '[aria-label=Opciones]', exact: true, pause: 900 })
    } else if (sq.tf) {
      let value = want === 'bien'
      if (q?.body.mode === 'truefalse') value = want === 'bien' ? q.body.answer : !q.body.answer
      await this.tap(value ? 'Verdadero' : 'Falso', `Responde «${value ? 'Verdadero' : 'Falso'}»${q ? (want === 'bien' ? ' (correcta)' : ' (incorrecta, a propósito)') : ' (sin saber cuál es la correcta)'}`, { exact: true, pause: 900 })
    } else if (sq.order) {
      // Ordenar arrastrando: se deja como viene (nunca viene ordenado: cuenta como error).
    } else {
      const m = (await this.center('section[aria-label=Mapa]')) ?? { x: this.size.width * 0.6, y: this.size.height * 0.35 }
      await this.step('Toca un punto del mapa', () => this.tapAt(m.x + 25, m.y - 30), 900)
    }
    await this.tap('Comprobar', 'Toca «Comprobar»', { exact: true, pause: 2200 })
    if (next) await this.tap(next, `Toca «${next}»`, { pause: 1200 })
  }

  async finish() {
    await wait(1500)
    await this.s('Page.stopScreencast').catch(() => {})
    const md = [
      `# ${this.title}`,
      '',
      `Pantalla de ${this.size.width} × ${this.size.height} px${this.size.mobile ? ' (celular, con toques)' : ' (computadora, con mouse)'}. Video: \`../${this.name}.webm\` (${this.wallSinceStart().toFixed(0)} s).`,
      '',
      '**Tiempo de respuesta**: desde el toque hasta el primer cambio en la pantalla / hasta que la pantalla queda quieta (sin cambios durante 0,6 s). Medido en este equipo con `npm run dev` (la versión publicada es más rápida: está optimizada).',
      '',
      '| # | Pantalla | Acción | Primer cambio | Pantalla quieta | Consola | Captura |',
      '|---|---|---|---|---|---|---|',
      ...this.steps.map((s) => `| ${s.n} | ${s.screen.replace(/\|/g, '·')} | ${s.action.replace(/\|/g, '·')} | ${s.first === null ? '—' : `${s.first} ms`} | ${s.settle === null ? '—' : `${s.settle} ms`} | ${s.console.length ? s.console.map((c) => c.replace(/\|/g, '·')).join('<br>') : '—'} | [${s.shot}](capturas/${s.shot}) |`),
      '',
    ]
    writeFileSync(join(this.dir, 'pasos.md'), md.join('\n'))
    return { frameDir: this.frameDir, frames: this.frames, captions: this.captions }
  }
}

// ── Del montón de cuadros al video (.webm) ───────────────────────────
async function encode(name: string, rec: { frameDir: string; frames: { file: string; t: number }[]; captions: { t: number; text: string }[] }, size: { width: number; height: number; scale: number }, bitrate: number) {
  const W = Math.round(size.width * Math.min(size.scale, 1.5))
  const H = Math.round(size.height * Math.min(size.scale, 1.5))
  const BAR = Math.round(30 * Math.min(size.scale, 1.5))
  // Los tiempos de las franjas están en reloj de pared; los de los cuadros, en el reloj de Edge: se alinean por el comienzo.
  const page = `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#222"><canvas id="c" width="${W}" height="${H + BAR}"></canvas><script>
  (async () => {
    const frames = ${JSON.stringify(rec.frames)};
    const caps = ${JSON.stringify(rec.captions)};
    const c = document.getElementById('c'); const g = c.getContext('2d');
    const load = (f) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = '/f/' + f; });
    const stream = c.captureStream(20);
    const type = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm';
    const recd = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: ${bitrate} });
    const chunks = []; recd.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const caption = (t) => { let k = ''; for (const x of caps) if (x.t <= t + 0.2) k = x.text; return k; };
    const draw = (img, t) => { if (img) g.drawImage(img, 0, 0, ${W}, ${H}); g.fillStyle = '#1d1a17'; g.fillRect(0, ${H}, ${W}, ${BAR}); g.fillStyle = '#f3e9d8'; g.font = 'bold ${Math.round(BAR * 0.5)}px sans-serif'; g.textBaseline = 'middle'; g.fillText(caption(t).slice(0, ${Math.round(W / (BAR * 0.27))}), ${Math.round(BAR * 0.3)}, ${H + BAR / 2}); };
    let ahead = []; for (let i = 0; i < Math.min(40, frames.length); i++) ahead[i] = load(frames[i].file);
    const first = await ahead[0]; draw(first, 0);
    recd.start(1000);
    const start = performance.now();
    let last = first;
    for (let i = 0; i < frames.length; i++) {
      if (i + 40 < frames.length) ahead[i + 40] = load(frames[i + 40].file);
      const img = await ahead[i]; ahead[i] = null;
      const due = start + frames[i].t * 1000;
      const left = due - performance.now(); if (left > 0) await new Promise((r) => setTimeout(r, left));
      // Mientras espera, la franja se actualiza (pantallas quietas): se redibuja cada 250 ms.
      draw(img || last, frames[i].t); if (img) last = img;
    }
    const end = performance.now() + 1500; while (performance.now() < end) { draw(last, (performance.now() - start) / 1000); await new Promise((r) => setTimeout(r, 250)); }
    recd.stop(); await new Promise((r) => (recd.onstop = r));
    const blob = new Blob(chunks, { type: 'video/webm' });
    await fetch('/subir?ms=' + Math.round(performance.now() - start), { method: 'POST', body: blob });
    document.title = 'listo';
  })().catch((e) => { document.title = 'error: ' + e; });
  </script>`
  let done: (v: { data: Buffer; ms: number }) => void
  const got = new Promise<{ data: Buffer; ms: number }>((r) => (done = r))
  const server = createServer((req, res) => {
    if (req.url === '/') { res.writeHead(200, { 'content-type': 'text/html' }); res.end(page); return }
    if (req.url?.startsWith('/f/')) {
      try { res.writeHead(200, { 'content-type': 'image/jpeg' }); res.end(readFileSync(join(rec.frameDir, req.url.slice(3)))) } catch { res.writeHead(404); res.end() }
      return
    }
    if (req.url?.startsWith('/subir')) {
      const parts: Buffer[] = []
      req.on('data', (d) => parts.push(d))
      req.on('end', () => { res.end('ok'); done({ data: Buffer.concat(parts), ms: Number(new URL(req.url!, 'http://x').searchParams.get('ms')) }) })
      return
    }
    res.writeHead(404); res.end()
  }).listen(9351)
  const edge = await launchEdge(['--autoplay-policy=no-user-gesture-required'])
  const { targetId } = await edge.cdp.send('Target.createTarget', { url: 'about:blank' })
  const { sessionId } = await edge.cdp.send('Target.attachToTarget', { targetId, flatten: true })
  await edge.cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: H + BAR, deviceScaleFactor: 1, mobile: false }, sessionId)
  await edge.cdp.send('Page.navigate', { url: 'http://127.0.0.1:9351/' }, sessionId)
  const video = await got
  await edge.close()
  server.close()
  writeFileSync(join(OUT, `${name}.webm`), fixDuration(video.data, video.ms))
  rmSync(rec.frameDir, { recursive: true, force: true })
  return video
}

/**
 * MediaRecorder no escribe la duración del video: sin ella, los reproductores no dejan adelantar.
 * Se agrega el elemento Duration (milisegundos, número de 8 bytes) dentro de "Info".
 */
function fixDuration(buf: Buffer, ms: number): Buffer {
  const INFO = Buffer.from([0x15, 0x49, 0xa9, 0x66])
  const at = buf.indexOf(INFO)
  if (at < 0) return buf
  const first = buf[at + 4]
  let len = 1
  while (len <= 8 && !(first & (0x80 >> (len - 1)))) len++
  let size = first & (0xff >> len)
  for (let i = 1; i < len; i++) size = size * 256 + buf[at + 4 + i]
  const contentStart = at + 4 + len
  const content = buf.subarray(contentStart, contentStart + size)
  if (content.includes(Buffer.from([0x44, 0x89]))) return buf
  const duration = Buffer.alloc(11)
  duration[0] = 0x44
  duration[1] = 0x89
  duration[2] = 0x88
  duration.writeDoubleBE(ms, 3)
  const newSize = size + duration.length
  const sizeField = Buffer.alloc(8)
  sizeField[0] = 0x01
  sizeField.writeUIntBE(newSize, 2, 6)
  return Buffer.concat([buf.subarray(0, at), INFO, sizeField, content, duration, buf.subarray(contentStart + size)])
}

// ── Los recorridos ──────────────────────────────────────────────────
const PHONE = { width: 390, height: 844, mobile: true, scale: 2 }
const DESK = { width: 1280, height: 800, mobile: false, scale: 1 }

async function walkTour(r: Recording, maxSteps = 80, stopAfterRuns = Infinity) {
  let runs = 0
  for (let i = 0; i < maxSteps; i++) {
    if (await r.eval<boolean>(`document.body.innerText.includes('Terminaste tu paseo')`)) return
    if (runs >= stopAfterRuns) return
    if (await r.has('Siguiente tramo')) { await r.tap('Siguiente tramo', 'Toca «Siguiente tramo»', { pause: 1800 }); runs++; continue }
    if (await r.has('Llegué')) { await r.tap('Llegué', 'Toca «Llegué…»', { pause: 1600 }); runs++; continue }
    if (await r.screenQuestion()) { await r.answer('bien', 'Seguir el paseo'); continue }
    throw new Error('El paseo se trabó: no hay botón para seguir')
  }
}

async function doLesson(r: Recording, wants: ('bien' | 'mal')[] = ['bien', 'bien', 'bien']) {
  for (let k = 0; k < 6 && !(await r.screenQuestion()); k++) {
    if (!(await r.tapIf('Siguiente', 'Toca «Siguiente…»', { pause: 1800 }))) break
  }
  for (let i = 0; i < 3; i++) {
    if (!(await r.screenQuestion())) break
    await r.answer(wants[i] ?? 'bien', i < 2 ? 'Siguiente' : 'Terminar la lección')
  }
}

async function practiceRound(r: Recording, plan: ('bien' | 'mal')[], seedFromHash = true) {
  if (seedFromHash) {
    const hash = await r.eval<string>('location.hash')
    const [, type, level, seed] = hash.split('/')
    for (const q of buildSession(quizCtx, Number(seed), { type: type as any, level: level as any })) ORACLE.push(q)
  }
  for (let i = 0; i < plan.length; i++) {
    if (!(await r.screenQuestion())) break
    const last = i === plan.length - 1
    await r.answer(plan[i], last ? '' : 'Siguiente')
    if (last) await r.tapIf('Ver el resumen', 'Toca «Ver el resumen»', { pause: 2500 }) || await r.tapIf('Terminar', 'Toca «Terminar»', { pause: 2500 }) || await r.tapIf('Siguiente', 'Toca «Siguiente»', { pause: 2500 })
  }
}

const SCENARIOS: Record<string, { title: string; size: typeof PHONE; bitrate: number; run: (r: Recording) => Promise<void> }> = {
  A: {
    title: 'A · Celular, primera visita: portada → recorrido completo con Balú → Lección 1',
    size: PHONE, bitrate: 1_400_000,
    async run(r) {
      await r.start('/')
      await r.scroll('Baja por la portada para ver los caminos', 420)
      await r.tap('Aprender', 'Toca «Aprender · Empieza aquí»', { pause: 2200 })
      for (let i = 0; i < 3; i++) await r.tap('Siguiente lado', 'Toca «Siguiente lado»', { pause: 2600 })
      await r.tap('Elegir mis lugares', 'Toca «Elegir mis lugares»', { pause: 2200 })
      addTour(['catedral-de-trujillo', 'plazuela-el-recreo'])
      await r.tap('Catedral de Trujillo', 'Elige «Catedral de Trujillo»')
      await r.tap('Plazuela El Recreo', 'Elige «Plazuela El Recreo»')
      await r.tap('Empezar mi paseo', 'Toca «Empezar mi paseo (2)»', { pause: 2200 })
      await walkTour(r)
      await r.scroll('Baja por la pantalla final', 500)
      addLesson(1)
      await r.tap('Sí, ir a la Lección 1', 'Toca «Sí, ir a la Lección 1»', { pause: 2400 })
      await doLesson(r)
      await r.scroll('Mira el final de la lección', 300)
    },
  },
  B: {
    title: 'B · Celular: Explorar, buscar «catedral», ficha, perspectiva, capas, modo fantasma, giro y portadas',
    size: PHONE, bitrate: 1_400_000,
    async run(r) {
      await r.start('/#explorar')
      await r.tap('Buscar calle, lugar o esquina', 'Toca el buscador', { pause: 900 })
      await r.type('catedral', 'Escribe «catedral»')
      await r.tap('Catedral de Trujillo', 'Elige «Catedral de Trujillo» en los resultados', { pause: 2400 })
      await r.tapIf('Cambiar la altura del panel', 'Agranda el panel de la ficha', { pause: 1600 })
      for (let i = 0; i < 5 && !(await r.atEnd({ x: 372, y: 640 })); i++) await r.scroll('Baja por la ficha', 300, { x: 372, y: 640 })
      await r.tapIf('Quitar la selección', 'Cierra la ficha', { pause: 1600 })
      await r.tap('▾', 'Abre el menú de perspectiva', { pause: 1600 })
      await r.tap('Av. Perú', 'Elige la perspectiva «Av. Perú»', { pause: 2400, within: '[role=menu]' })
      await r.tap('Capas', 'Abre «Capas»', { pause: 1600 })
      await r.tap('Puntos de referencia', 'Apaga «Puntos de referencia»', { pause: 1400 })
      // En el celular el menú tapa los botones redondos: se cierra tocando fuera, en el mapa.
      await r.step('Cierra «Capas» tocando fuera del menú', () => r.tapAt(60, 260), 1400)
      await r.tap('Modo fantasma', 'Activa el modo fantasma', { pause: 2400, exact: true })
      const blank = await r.eval<{ x: number; y: number } | null>(`(() => { const e = [...document.querySelectorAll('svg rect')].map((r) => [r, r.getBoundingClientRect()]).find(([r, b]) => r.getAttribute('stroke-dasharray') === '4 3' && b.top > 250 && b.bottom < innerHeight * 0.55 && b.left > 30 && b.right < innerWidth - 80); if (!e) return null; const b = e[1]; return { x: b.left + b.width / 2, y: b.top + b.height / 2 } })()`)
      if (blank) await r.step('Toca un espacio en blanco para revelar el nombre', () => r.tapAt(blank.x, blank.y), 2000)
      await r.tap('Salir del modo fantasma', 'Sale del modo fantasma', { pause: 1600, exact: true })
      await r.rotate('Gira el mapa con dos dedos', { x: 195, y: 380 }, 55)
      await r.tap('Brújula', 'Toca la brújula (vuelve a «Norte arriba»)', { pause: 2000 })
      await r.tap('▾', 'Abre el menú de perspectiva', { pause: 1400 })
      await r.tap('Av. Perú', 'Vuelve a «Av. Perú» para tocar su portada', { pause: 2200, within: '[role=menu]' })
      const portal = await r.mapText('Av. Perú')
      if (portal) {
        // Lo que una persona tocaría primero: la marca sobre la Av. España (abre la esquina).
        await r.step('Toca la marca de la portada de la Av. Perú (sobre la Av. España)', () => r.tapAt(portal.x, portal.y - portal.h - 6), 2400)
        await r.tapIf('Quitar la selección', 'Cierra la ficha', { pause: 1000 })
        // La portada se elige tocando su avenida, por fuera del óvalo (debajo de su nombre en esta vista).
        await r.step('Toca la Av. Perú por fuera del óvalo', () => r.tapAt(portal.x, portal.y + portal.h + 16), 2600)
      }
      await r.tapIf('Quitar la selección', 'Cierra la ficha de la portada', { pause: 1200 })
      await r.tap('▾', 'Abre el menú de perspectiva', { pause: 1400 })
      await r.tap('Av. Moche', 'Elige el acceso «Av. Moche»', { pause: 2400, within: '[role=menu]' })
      // Marcas de acceso: un círculo con un punto (radio 0,38). Con el lado de Moche abajo, la de la Av. Moche es la más baja.
      const access = await r.eval<{ x: number; y: number } | null>(`(() => { const marks = [...document.querySelectorAll('g')].filter((g) => { const c = [...g.children]; if (c.length < 2 || !c.every((e) => e.tagName === 'circle')) return false; const [a, b] = c.slice(-2).map((e) => +e.getAttribute('r')); return Math.abs(b / a - 0.38) < 0.02 }).map((g) => g.getBoundingClientRect()).filter((b) => b.width > 0 && b.bottom < innerHeight * 0.58); if (!marks.length) return null; const b = marks.sort((p, q) => q.top - p.top)[0]; return { x: b.left + b.width / 2, y: b.top + b.height / 2 } })()`)
      await r.tapIf('Quitar la selección', 'Cierra la ficha del acceso', { pause: 1200 })
      if (access) await r.step('Toca la marca de un acceso en el mapa (la más cercana a la Av. Moche)', () => r.tapAt(access.x, access.y), 2600)
      else console.log('  ⚠️ No encontré la marca del acceso')
    },
  },
  C: {
    title: 'C · Celular: Practicar → ronda mezclada fácil completa (con errores a propósito) → resumen → «Repasar mis errores»',
    size: PHONE, bitrate: 1_400_000,
    async run(r) {
      await r.start('/')
      await r.scroll('Baja por la portada', 420)
      await r.tap('Practicar', 'Toca «Practicar»', { pause: 1800 })
      await r.tap('Ronda mezclada', 'Elige «Ronda mezclada»')
      await r.tap('Fácil', 'Elige el nivel «Fácil»', { within: '[aria-label=Nivel]' })
      await r.tap('Empezar', 'Toca «Empezar»', { pause: 2000 })
      await practiceRound(r, ['bien', 'mal', 'bien', 'bien', 'mal', 'bien', 'bien', 'mal', 'bien', 'bien'])
      await r.scroll('Baja por el resumen', 400)
      await r.tap('Repasar mis', 'Toca «Repasar mis errores»', { pause: 2000 })
      for (let i = 0; i < 10 && (await r.screenQuestion()); i++) {
        await r.answer('bien', '')
        if (!(await r.tapIf('Siguiente', 'Toca «Siguiente»', { pause: 1400 }))) break
      }
      await r.tapIf('Ver el resumen', 'Toca «Ver el resumen» del repaso', { pause: 2500 })
      await r.scroll('Mira el resultado del repaso', 300)
    },
  },
  D: {
    title: 'D · Computadora: portada, recorrido, Explorar y Practicar en versión corta, con el panel lateral y la vista previa',
    size: DESK, bitrate: 1_800_000,
    async run(r) {
      await r.start('/')
      for (const p of ['Explorar', 'Aprender', 'Practicar']) {
        const at = await r.eval<{ x: number; y: number }>(`(() => { const b = [...document.querySelectorAll('nav[aria-label=Caminos] button')].find((e) => e.innerText.includes(${JSON.stringify(p)})).getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 } })()`)
        await r.step(`Pasa el mouse por «${p}» (el óvalo muestra de qué se trata)`, () => r.moveMouse(at.x, at.y, 700), 2200)
      }
      await r.tap('Aprender', 'Hace clic en «Aprender · Empieza aquí»', { pause: 2200 })
      await r.tap('Saltar la introducción', 'Hace clic en «Saltar la introducción»', { pause: 1800 })
      addTour(['casa-de-la-emancipacion'])
      await r.tap('Casa de la Emancipación', 'Elige «Casa de la Emancipación»')
      await r.tap('Empezar mi paseo', 'Hace clic en «Empezar mi paseo»', { pause: 2400 })
      await walkTour(r, 10, 2)
      await r.tap('Plegar el panel', 'Pliega el panel lateral', { pause: 2000 })
      await r.tap('Abrir el panel', 'Despliega el panel lateral', { pause: 2000 })
      await r.step('Va a Explorar', () => r.eval(`location.hash = 'explorar'`), 2000)
      await r.tap('Buscar calle, lugar o esquina', 'Hace clic en el buscador', { pause: 800 })
      await r.type('catedral', 'Escribe «catedral»')
      await r.tap('Catedral de Trujillo', 'Elige «Catedral de Trujillo»', { pause: 2400 })
      await r.scroll('Baja por la ficha', 500, { x: 200, y: 500 })
      await r.tapIf('Quitar la selección', 'Cierra la ficha', { pause: 1400 })
      // Vista previa al pasar el mouse: dos íconos de lugares que se vean en el mapa (fuera del panel).
      const icons = await r.eval<string[]>(`[...document.querySelectorAll('[data-lugar]')].filter((g) => { const b = g.getBoundingClientRect(); return b.width > 4 && b.left > 460 && b.right < innerWidth - 80 && b.top > 120 && b.bottom < innerHeight - 60 }).map((g) => g.getAttribute('data-lugar'))`)
      for (const id of [...new Set(icons)].slice(0, 2)) await r.hover(`[data-lugar="${id}"]`, `Pasa el mouse por un lugar (${id}): vista previa`)
      await r.tap('Plegar el panel', 'Pliega el panel lateral', { pause: 1800 })
      await r.tap('Abrir el panel', 'Despliega el panel lateral', { pause: 1800 })
      await r.step('Va a Practicar', () => r.eval(`location.hash = 'practicar'`), 1800)
      await r.tap('Ronda mezclada', 'Elige «Ronda mezclada»')
      await r.tap('Fácil', 'Elige «Fácil»', { within: '[aria-label=Nivel]' })
      await r.tap('Empezar', 'Hace clic en «Empezar»', { pause: 2000 })
      const hash = await r.eval<string>('location.hash')
      const [, type, level, seed] = hash.split('/')
      for (const q of buildSession(quizCtx, Number(seed), { type: type as any, level: level as any })) ORACLE.push(q)
      for (const want of ['bien', 'mal', 'bien'] as const) await r.answer(want, 'Siguiente')
    },
  },
  E: {
    title: 'E · Celular: lista de Aprender y una lección con el mapa girado',
    size: PHONE, bitrate: 1_400_000,
    async run(r) {
      await r.start('/#aprender')
      for (let i = 0; i < 3; i++) await r.scroll('Baja por el camino de lecciones', 600)
      for (let i = 0; i < 3; i++) await r.scroll('Vuelve arriba', -600)
      addLesson(1)
      await r.tap('Empezar: lección 1', 'Toca «Empezar: lección 1»', { pause: 2200 })
      await r.tapIf('▾', 'Abre el menú de perspectiva del mapa', { pause: 1600 })
      await r.tapIf('Av. Perú', 'Elige «Av. Perú»', { pause: 2400, within: '[role=menu]' })
      const m = await r.center('[aria-label^="Mapa del Centro"]')
      if (m) await r.rotate('Gira el mapa con dos dedos', { x: m.x, y: m.y }, 40)
      await doLesson(r, ['bien', 'mal', 'bien'])
    },
  },
}

mkdirSync(OUT, { recursive: true })
for (const key of WHICH) {
  const sc = SCENARIOS[key]
  console.log(`\n${sc.title}`)
  const names: Record<string, string> = { A: 'A-celular-primera-visita', B: 'B-celular-explorar', C: 'C-celular-practicar', D: 'D-compu', E: 'E-celular-aprender' }
  const edge = await launchEdge()
  const r = new Recording(edge.cdp, names[key], sc.title, sc.size)
  let failed = ''
  try {
    await sc.run(r)
  } catch (e) {
    failed = (e as Error).message
    console.log(`  ⚠️ ${failed}`)
    await r.step(`(se detuvo: ${failed})`, async () => {}, 1500).catch(() => {})
  }
  const rec = await r.finish()
  await edge.close()
  console.log(`  ${rec.frames.length} cuadros; grabando el video…`)
  const v = await encode(names[key], rec, sc.size, sc.bitrate)
  console.log(`  ✅ ${names[key]}.webm: ${(v.data.length / 1e6).toFixed(1)} MB, ${(v.ms / 1000).toFixed(0)} s${failed ? ' (incompleto)' : ''}`)
}
