// Auditoría de los 9 juegos de Practicar (después del cierre de la Fase 6). SOLO ANÁLISIS: no cambia
// ningún juego. Escribe referencia/auditoria-juegos-datos.json con los números, que luego usa
// scripts/audit-games-report.ts para escribir referencia/auditoria-juegos.md.
//
// "Prueba del adivinador": un jugador que NO sabe nada del mapa responde 200 preguntas por juego y
// nivel usando solo lo que dice la pregunta (y lo que el mapa deja leer: nombres de calles si la
// pregunta los muestra, el óvalo, los adoquines de las peatonales). Prueba varias tretas y se
// queda con la mejor, elegida con la mitad de las preguntas y medida con la otra mitad (validación
// cruzada de 2 partes), para que no "aprenda de memoria" las mismas preguntas en que se mide.
//
// Uso: node scripts/audit-games.ts

import { writeFileSync } from 'node:fs'
import { quizCtx as ctx } from '../src/logic/appModel.ts'
import { detectiveClues, type DetectiveFact } from '../src/logic/questions/detective.ts'
import { generate } from '../src/logic/questions/engine.ts'
import { interiorCorners, landmarkCorners, RING } from '../src/logic/questions/facts.ts'
import { createRng } from '../src/logic/questions/random.ts'
import { QUESTION_TYPES, type Difficulty, type Question, type QuestionType } from '../src/logic/questions/types.ts'

const N = 200
const LEVELS: Difficulty[] = ['facil', 'medio', 'dificil']

// ── Texto ──────────────────────────────────────────────────────────
const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
const STOP = new Set(['de', 'la', 'el', 'los', 'las', 'y', 'e', 'a', 'en', 'un', 'una', 'del', 'al', 'por', 'que', 'es', 'mi', 'soy', 'me', 'te', 'se', 'su', 'con', 'o', 'jr', 'av', 'lugar', 'calle', 'esta', 'estoy', 'manzana', 'da', 'quien', 'lee', 'pistas', 'elige'])
const words = (s: string) => fold(s).split(/[^a-z0-9ñ]+/).filter((w) => w.length > 1 && !STOP.has(w))
/** Vocabulario general (no del mapa): qué palabras de un nombre dicen qué tipo de lugar es. */
const KIND_WORDS: Record<string, string[]> = {
  iglesia: ['iglesia', 'catedral', 'basilica', 'monasterio', 'templo'],
  colegio: ['colegio', 'seminario'],
  universidad: ['universidad', 'paraninfo'],
  plaza: ['plaza', 'plazuela'],
  paseo: ['paseo'],
  comercio: ['galerias', 'supermercado', 'mercado', 'tienda', 'portal', 'cineplanet', 'hotel'],
  banco: ['banco', 'bcp', 'bbva', 'interbank', 'scotiabank'],
  servicio: ['serpost', 'correo', 'reniec', 'registro'],
  cultura: ['teatro', 'cine', 'biblioteca', 'cultural'],
  museo: ['museo'],
  casona: ['casa', 'palacio', 'casona'],
  gobierno: ['gobierno', 'municipalidad', 'sunat', 'prefectura'],
  justicia: ['corte', 'justicia', 'fiscalia'],
  salud: ['hospital', 'clinica', 'salud', 'essalud'],
  deporte: ['club', 'coliseo', 'estadio'],
}
const expand = (ws: string[]) => ws.flatMap((w) => KIND_WORDS[w] ?? [w])
const questionText = (q: Question) => [q.prompt, q.hint ?? '', ...(q.clues ?? [])].join(' ')

const STREETS = ctx.data.streets
const streetNamesIn = (text: string) => {
  const t = fold(text)
  return STREETS.filter((s) => s.id !== RING && new RegExp(`\\b${fold(s.name).replace(/[.]/g, '\\.')}\\b`).test(t))
    .sort((a, b) => t.indexOf(fold(a.name)) - t.indexOf(fold(b.name)))
}
/** "Solo hacia Colón" → "solo hacia [S1]" (S1 = la primera calle que nombra la pregunta). */
function pattern(label: string, q: Question): string {
  let out = fold(label)
  const mentioned = streetNamesIn(questionText(q))
  for (const s of [...STREETS].sort((a, b) => b.name.length - a.name.length)) {
    const i = mentioned.findIndex((m) => m.id === s.id)
    out = out.replace(new RegExp(`\\b${fold(s.name).replace(/[.]/g, '\\.')}\\b`, 'g'), i >= 0 ? `[S${i + 1}]` : '[S?]')
  }
  for (const l of ctx.data.landmarks) out = out.replace(fold(l.name), '[L]')
  return out
}

// ── Tretas del adivinador: cada una da la probabilidad de acertar una pregunta ──
type Strategy = { name: string; p: (q: Question) => number; learn?: (train: Question[]) => void }

/** Acierto esperado eligiendo al azar entre las mejores (si la respuesta está entre ellas). */
function best<T>(items: T[], score: (t: T) => number, isAnswer: (t: T) => boolean, high = true): number {
  const scores = items.map(score)
  const top = high ? Math.max(...scores) : Math.min(...scores)
  const tied = items.filter((_, i) => scores[i] === top)
  return tied.some(isAnswer) ? 1 / tied.length : 0
}

function choiceStrategies(): Strategy[] {
  const echo = (q: Question, o: { label: string }) => {
    const t = new Set(expand(words(questionText(q))))
    return words(o.label).filter((w) => t.has(w)).length
  }
  const consensus = (q: Question, o: { id: string; label: string }) => {
    if (q.body.mode !== 'choice') return 0
    const mine = new Set(words(o.label))
    return q.body.options.filter((x) => x.id !== o.id).reduce((n, x) => n + words(x.label).filter((w) => mine.has(w)).length, 0)
  }
  const pick = (score: (q: Question, o: { id: string; label: string }) => number, high = true) => (q: Question) =>
    q.body.mode === 'choice' ? best(q.body.options, (o) => score(q, o), (o) => o.id === (q.body as { answer: string }).answer, high) : 0
  let position = 0
  let favorite = ''
  return [
    { name: 'al azar', p: (q) => (q.body.mode === 'choice' ? 1 / q.body.options.length : 0) },
    { name: 'repetir palabras de la pregunta', p: pick(echo) },
    { name: 'la opción que NO repite la pregunta', p: pick(echo, false) },
    { name: 'la opción del consenso (la que más se parece a las otras)', p: pick(consensus) },
    { name: 'la opción distinta de las otras', p: pick(consensus, false) },
    {
      name: 'siempre la misma posición',
      learn: (train) => {
        const hits = [0, 1, 2, 3].map((k) => train.filter((q) => q.body.mode === 'choice' && q.body.options[k]?.id === q.body.answer).length)
        position = hits.indexOf(Math.max(...hits))
      },
      p: (q) => (q.body.mode === 'choice' && q.body.options[position]?.id === q.body.answer ? 1 : 0),
    },
    {
      name: 'siempre el mismo tipo de respuesta',
      learn: (train) => {
        const count = new Map<string, number>()
        for (const q of train) if (q.body.mode === 'choice') {
          const a = q.body.options.find((o) => o.id === (q.body as { answer: string }).answer)!
          const k = pattern(a.label, q)
          count.set(k, (count.get(k) ?? 0) + 1)
        }
        favorite = [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? ''
      },
      p: (q) => {
        if (q.body.mode !== 'choice') return 0
        const match = q.body.options.filter((o) => pattern(o.label, q) === favorite)
        if (!match.length) return 1 / q.body.options.length
        return match.some((o) => o.id === (q.body as { answer: string }).answer) ? 1 / match.length : 0
      },
    },
  ]
}

function trueFalseStrategies(): Strategy[] {
  let always = true
  const ABSOLUTE = /\b(solo|siempre|nunca|todas?|todos|ninguna?|cualquier)\b/
  const statementOf = (q: Question) => fold(q.prompt + ' ' + ((q as { statement?: string }).statement ?? ''))
  return [
    { name: 'al azar', p: () => 0.5 },
    {
      name: 'siempre lo mismo',
      learn: (train) => {
        always = train.filter((q) => q.body.mode === 'truefalse' && q.body.answer).length * 2 >= train.length
      },
      p: (q) => (q.body.mode === 'truefalse' && q.body.answer === always ? 1 : 0),
    },
    { name: 'frases absolutas ("solo", "todas") son falsas', p: (q) => (q.body.mode === 'truefalse' && q.body.answer === !ABSOLUTE.test(statementOf(q)) ? 1 : 0) },
  ]
}

const factorial = (n: number): number => (n <= 1 ? 1 : n * factorial(n - 1))
function orderStrategies(): Strategy[] {
  const same = (q: Question, ids: string[]) => (q.body.mode === 'order' && ids.every((id, i) => id === (q.body as { answer: string[] }).answer[i]) ? 1 : 0)
  const items = (q: Question) => (q.body.mode === 'order' ? q.body.items : [])
  return [
    { name: 'al azar', p: (q) => 1 / factorial(items(q).length) },
    { name: 'al revés de como aparecen', p: (q) => same(q, [...items(q)].reverse().map((i) => i.id)) },
    { name: 'en orden alfabético', p: (q) => same(q, [...items(q)].sort((a, b) => a.label.localeCompare(b.label)).map((i) => i.id)) },
    { name: 'alfabético al revés', p: (q) => same(q, [...items(q)].sort((a, b) => b.label.localeCompare(a.label)).map((i) => i.id)) },
  ]
}

// ── Tocar el mapa ──────────────────────────────────────────────────
const CORNERS = interiorCorners(ctx)
const BLOCKS = ctx.model.blocks
const INNER_STREETS = STREETS.filter((s) => s.id !== RING)

/** ¿Qué pistas de Detective se pueden LEER en el mapa sin saber nada? */
const READABLE: Record<DetectiveFact['kind'], (names: boolean, places: boolean) => boolean> = {
  street: (names) => names, // el nombre está escrito en el mapa
  between: (names) => names, // con los nombres a la vista, se ve qué calle está entre las dos
  landmark: (names, places) => names && places, // el ícono con su nombre
  edge: () => true, // el óvalo se ve
  pedestrian: () => true, // los adoquines se ven
  twoway: () => true, // las flechas dobles se ven
  direction: () => false, // hace falta saber dónde queda "el lado de Moche": eso es memoria
}

/** Detective: esquinas que siguen en pie usando solo las pistas legibles (las k primeras). */
function detectiveLeft(q: Question, k = q.clues?.length ?? 0) {
  const corner = q.body.mode === 'map' ? q.body.answer.id : ''
  const facts = detectiveClues(ctx, corner, (q.clues ?? []).slice(0, k)).map((c) => c.fact)
  const names = !!q.map?.names
  const places = !!q.map?.places
  const holds = (f: DetectiveFact, c: (typeof CORNERS)[number]) => {
    const touching = ctx.data.segments.filter((s) => s.from === c.id || s.to === c.id)
    switch (f.kind) {
      case 'street': return c.streets.includes(f.street)
      case 'between': return c.streets.includes(f.middle)
      case 'landmark': return landmarkCorners(ctx, f.landmark).includes(c.id)
      case 'edge': return touching.some((s) => [s.from, s.to].some((id) => ctx.data.intersections.find((x) => x.id === id)!.streets.includes(RING)))
      case 'pedestrian': return touching.some((s) => s.flow === 'pedestrian')
      case 'twoway': return touching.some((s) => s.flow === 'twoway' && s.streetId !== RING)
      default: return true
    }
  }
  return CORNERS.filter((c) => facts.every((f) => !READABLE[f.kind](names, places) || holds(f, c)))
}

function mapStrategies(): Strategy[] {
  const chance = (q: Question) => {
    if (q.body.mode !== 'map') return 0
    return 1 / (q.body.accept === 'corner' ? CORNERS.length : q.body.accept === 'street' ? INNER_STREETS.length : BLOCKS.length)
  }
  return [
    { name: 'al azar', p: chance },
    {
      name: 'leer el mapa (nombres a la vista + texto)',
      p: (q) => {
        if (q.body.mode !== 'map') return 0
        const answer = q.body.answer.id
        if (q.type === 'detective') {
          const left = detectiveLeft(q)
          return left.some((c) => c.id === answer) ? 1 / left.length : 0
        }
        if (!q.map?.names) return chance(q)
        const said = streetNamesIn(questionText(q)).map((s) => s.id)
        if (!said.length) return chance(q)
        if (q.body.accept === 'corner') return best(CORNERS, (c) => c.streets.filter((s) => said.includes(s)).length, (c) => c.id === answer)
        if (q.body.accept === 'street') return best(INNER_STREETS, (s) => (said.includes(s.id) ? 1 : 0), (s) => s.id === answer)
        return chance(q)
      },
    },
  ]
}

// ── Correr ─────────────────────────────────────────────────────────
function strategiesFor(qs: Question[]): Strategy[] {
  const mode = qs[0].body.mode
  return mode === 'choice' ? choiceStrategies() : mode === 'truefalse' ? trueFalseStrategies() : mode === 'order' ? orderStrategies() : mapStrategies()
}
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length)

function crossValidate(qs: Question[]) {
  const folds = [qs.filter((_, i) => i % 2 === 0), qs.filter((_, i) => i % 2 === 1)]
  const results: { picked: string; test: number }[] = []
  for (const [train, test] of [[folds[0], folds[1]], [folds[1], folds[0]]]) {
    const list = strategiesFor(qs)
    let top = { s: list[0], score: -1 }
    for (const s of list) {
      s.learn?.(train)
      const score = mean(train.map(s.p))
      if (score > top.score + 1e-9) top = { s, score }
    }
    results.push({ picked: top.s.name, test: mean(test.map(top.s.p)) })
  }
  const all = strategiesFor(qs).map((s) => {
    s.learn?.(qs)
    return { name: s.name, score: mean(qs.map(s.p)) }
  })
  return { guesser: mean(results.map((r) => r.test)), picked: [...new Set(results.map((r) => r.picked))], all }
}

/** Segundos que tomaría (lectura a 3,5 palabras por segundo + mirar + responder). */
function seconds(q: Question): number {
  const optionWords = q.body.mode === 'choice' ? q.body.options.reduce((n, o) => n + o.label.split(/\s+/).length, 0) : q.body.mode === 'order' ? q.body.items.length : 0
  const read = (questionText(q).split(/\s+/).length + optionWords) / 3.5
  const act = { choice: 1.5, truefalse: 1, order: 2.5 * (q.body.mode === 'order' ? q.body.items.length : 0), map: 3 }[q.body.mode]
  const think = q.body.mode === 'map' || q.body.mode === 'order' ? 4 : 2.5
  return read + act + think + (q.photo ? 2 : 0) + (q.clues ? q.clues.length : 0)
}

const rows: unknown[] = []
for (const type of QUESTION_TYPES) for (const level of LEVELS) {
  const rng = createRng(QUESTION_TYPES.indexOf(type) * 1000 + LEVELS.indexOf(level) * 100 + 7)
  const qs: Question[] = []
  for (let tries = 0; qs.length < N && tries < N * 20; tries++) {
    const q = generate(ctx, rng, type as QuestionType, level)
    if (q) qs.push(q)
  }
  const cv = crossValidate(qs)
  const chance = mean(qs.map(strategiesFor(qs)[0].p))
  const positions = qs[0].body.mode === 'choice'
    ? [0, 1, 2, 3].map((k) => qs.filter((q) => q.body.mode === 'choice' && q.body.options[k]?.id === q.body.answer).length / qs.length)
    : null
  const detective = type === 'detective'
    ? {
        clues: mean(qs.map((q) => q.clues!.length)),
        namesStreet: qs.filter((q) => detectiveClues(ctx, (q.body as { answer: { id: string } }).answer.id, q.clues!).some((c) => c.fact.kind === 'street')).length / qs.length,
        namesBoth: qs.filter((q) => detectiveClues(ctx, (q.body as { answer: { id: string } }).answer.id, q.clues!).filter((c) => c.fact.kind === 'street').length >= 2).length / qs.length,
        readUnique: qs.filter((q) => detectiveLeft(q).length === 1).length / qs.length,
        // ¿En qué pista queda una sola esquina leyendo el mapa? (solo las que lo logran)
        readAt: mean(qs.flatMap((q) => {
          for (let k = 1; k <= q.clues!.length; k++) if (detectiveLeft(q, k).length === 1) return [k]
          return []
        })),
      }
    : null
  rows.push({
    type, level, n: qs.length, distinct: new Set(qs.map((q) => q.id)).size, mode: qs[0].body.mode,
    names: qs[0].map?.names ?? null, places: qs[0].map?.places ?? null,
    chance, guesser: cv.guesser, picked: cv.picked, all: cv.all, positions, detective,
    seconds: mean(qs.map(seconds)),
    promptWords: mean(qs.map((q) => q.prompt.split(/\s+/).length)),
    withHint: qs.filter((q) => q.hint).length / qs.length,
    sample: qs.slice(0, 2).map((q) => ({ prompt: q.prompt, clues: q.clues, options: q.body.mode === 'choice' ? q.body.options.map((o) => (o.id === q.body.answer ? '✔ ' : '') + o.label) : undefined })),
  })
  console.log(`${type.padEnd(16)} ${level.padEnd(8)} n=${qs.length} distintas=${new Set(qs.map((q) => q.id)).size} azar=${(chance * 100).toFixed(1)}% adivinador=${(cv.guesser * 100).toFixed(1)}% (${cv.picked.join(' / ')})`)
}
writeFileSync(new URL('../referencia/auditoria-juegos-datos.json', import.meta.url), JSON.stringify(rows, null, 2))
console.log('Escrito referencia/auditoria-juegos-datos.json')
