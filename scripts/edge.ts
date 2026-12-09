// Ayudante: abre Microsoft Edge sin ventana y lo controla con su "protocolo de depuración" (el mismo
// que usan las herramientas de desarrollador). Lo usan los scripts de fotos y de Street View.
// No necesita librerías: Node ya trae WebSocket.

import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

export interface Edge {
  send: (method: string, params?: Record<string, unknown>) => Promise<Record<string, any>>
  /** Evalúa una expresión en la página y devuelve su valor (espera las promesas). */
  evaluate: <T = unknown>(expression: string) => Promise<T>
  close: () => void
}

export async function openEdge({ port = 9334, gpu = false }: { port?: number; gpu?: boolean } = {}): Promise<Edge> {
  const profile = mkdtempSync(join(tmpdir(), 'intramuros-edge-'))
  const flags = gpu
    ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] // Street View necesita WebGL
    : ['--disable-gpu']
  const edge = spawn(EDGE, [
    '--headless=new', ...flags, '--hide-scrollbars', '--no-first-run', '--lang=es-PE',
    `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, 'about:blank',
  ])
  let wsUrl = ''
  for (let i = 0; i < 50 && !wsUrl; i++) {
    try {
      const tabs = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()) as { type: string; webSocketDebuggerUrl: string }[]
      wsUrl = tabs.find((t) => t.type === 'page')?.webSocketDebuggerUrl ?? ''
    } catch {
      await wait(200)
    }
  }
  if (!wsUrl) throw new Error('Edge no respondió')
  const ws = new WebSocket(wsUrl)
  await new Promise((r) => ws.addEventListener('open', r, { once: true }))
  let nextId = 1
  const pending = new Map<number, (msg: Record<string, any>) => void>()
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(String(ev.data))
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)!(msg)
      pending.delete(msg.id)
    }
  })
  const send: Edge['send'] = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = nextId++
      pending.set(id, (msg) => (msg.error ? reject(new Error(`${method}: ${msg.error.message}`)) : resolve(msg.result ?? {})))
      ws.send(JSON.stringify({ id, method, params }))
    })
  const evaluate: Edge['evaluate'] = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
    return r.result?.value
  }
  const close = () => {
    ws.close()
    edge.kill()
    setTimeout(() => {
      try {
        rmSync(profile, { recursive: true, force: true })
      } catch {
        /* Edge puede tardar en soltar la carpeta */
      }
    }, 500)
  }
  return { send, evaluate, close }
}
