import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import * as data from '../data/index.ts'
import { accessInfo } from './accesses.ts'
import { appModel, EXPLORE_ONLY_ACCESSES, guidedPerspective, quizCtx } from './appModel.ts'
import { buildCityMap } from './cityMap.ts'
import { cornerInfo, landmarkInfo, referenceInfo, streetInfo } from './explore.ts'
import { lessonQuestions } from './lessonQuestions.ts'
import { LESSONS } from './lessons.ts'
import { entryOrientation } from './perspective.ts'
import { placeAddress, walkText } from './placeCard.ts'
import { buildSession } from './questions/engine.ts'
import { QUESTION_TYPES, TYPE_DESCRIPTIONS, TYPE_EXAMPLES, type QuizContext } from './questions/types.ts'
import { buildTour, TOUR_GRID, tourQuestion } from './tour.ts'

// La Av. Moche (decisión de Camila, Fase 7, Paso A): es solo un ACCESO y aparece ÚNICAMENTE en
// Explorar (su marca en el mapa, su ficha y el grupo "Accesos" del selector de perspectiva).
// El lado del óvalo que antes se llamaba "lado de Moche" ahora es el "lado de Atahualpa".
// Esta prueba falla si la palabra "Moche" sale en cualquier otro texto.
// Con mayúscula: el id interno `av-moche` no es un texto que se vea.
const MOCHE = /Moche/

describe('La Av. Moche, solo en Explorar', () => {
  it('ningún texto del código la nombra (fuera de los datos y de los comentarios)', () => {
    const files = (dir: string): string[] =>
      readdirSync(dir).flatMap((f) => {
        const p = join(dir, f)
        return statSync(p).isDirectory() ? (f === 'data' ? [] : files(p)) : /\.(ts|tsx)$/.test(f) && !/\.test\./.test(f) ? [p] : []
      })
    const found: string[] = []
    for (const f of files(join(process.cwd(), 'src'))) {
      // Se quitan los comentarios (/* … */ y // …): ahí sí se puede explicar la decisión.
      const code = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')
      code.split('\n').forEach((line, i) => MOCHE.test(line) && found.push(`${f}:${i + 1}: ${line.trim()}`))
    }
    expect(found).toEqual([])
  })

  it('fuera de Explorar, el mapa y los datos no tienen la Av. Moche', () => {
    expect(EXPLORE_ONLY_ACCESSES.has('av-moche')).toBe(true)
    expect(appModel.accesses.map((a) => a.id)).not.toContain('av-moche')
    expect((quizCtx.data.accesses ?? []).map((a) => a.id)).not.toContain('av-moche')
    // Si alguien eligió la Av. Moche en Explorar, las lecciones empiezan en "Norte arriba".
    expect(guidedPerspective('entry:av-moche')).toBe('north')
    expect(guidedPerspective('entry:av-peru')).toBe('entry:av-peru')
  })

  it('en las preguntas de los 9 juegos, sus 3 niveles y la ronda mezclada', () => {
    for (const type of [...QUESTION_TYPES, 'mezcla'] as const) {
      for (const level of ['facil', 'medio', 'dificil', 'mezcla'] as const) {
        if (type !== 'mezcla' && level === 'mezcla') continue
        for (let seed = 1; seed <= 12; seed++) {
          for (const q of buildSession(quizCtx, seed, { type, level })) {
            expect(JSON.stringify(q), `${type} ${level} ${q.id}`).not.toMatch(MOCHE)
          }
        }
      }
    }
  })

  it('en las lecciones (textos, mapas y preguntas) y en las descripciones de los juegos', () => {
    expect(JSON.stringify(LESSONS)).not.toMatch(MOCHE)
    for (const l of LESSONS) for (let seed = 0; seed < 30; seed++) expect(JSON.stringify(lessonQuestions(quizCtx, l, seed)), `lección ${l.number}`).not.toMatch(MOCHE)
    expect(JSON.stringify([TYPE_DESCRIPTIONS, TYPE_EXAMPLES])).not.toMatch(MOCHE)
  })

  it('en el recorrido con Balú (tramos, frases y mini preguntas)', () => {
    const knowns: string[][] = [[], ...TOUR_GRID.map((id) => [id]), TOUR_GRID.slice(0, 3), TOUR_GRID.slice(-3)]
    for (const known of knowns) {
      const tour = buildTour(quizCtx, known)
      expect(JSON.stringify(tour), known.join(',')).not.toMatch(MOCHE)
      for (const n of tour.questionAfter) expect(JSON.stringify(tourQuestion(quizCtx, tour, n, 7) ?? null)).not.toMatch(MOCHE)
    }
  })

  it('en Explorar, solo la ficha del propio acceso la nombra', () => {
    const model = buildCityMap({ ...data, areas: data.mapAreas, buildings: data.landmarkBuildings, references: data.referencePoints })
    const ctx: QuizContext = { data, model }
    const texts: [string, unknown][] = [
      ...data.streets.map((s) => [`calle ${s.id}`, streetInfo(s.id, data, model)] as [string, unknown]),
      ...data.intersections.map((c) => [`esquina ${c.id}`, cornerInfo(c.id, data, model)] as [string, unknown]),
      ...data.landmarks.map((l) => [`lugar ${l.id}`, [landmarkInfo(l.id, data, model), placeAddress(ctx, l.id), walkText(ctx, l.id)]] as [string, unknown]),
      ...data.referencePoints.map((r) => [`referencia ${r.id}`, referenceInfo(r.id, data, model)] as [string, unknown]),
      ...data.entries.map((e) => [`portada ${e.id}`, entryOrientation(e.id, data, model)] as [string, unknown]),
      ...data.accesses.filter((a) => a.id !== 'av-moche').map((a) => [`acceso ${a.id}`, accessInfo(a.id, data, model)] as [string, unknown]),
    ]
    for (const [what, t] of texts) expect(JSON.stringify(t ?? null), what).not.toMatch(MOCHE)
    // Su propia ficha sí existe: su nombre sale de los datos.
    expect(data.accesses.find((a) => a.id === 'av-moche')?.name).toBe('Av. Moche')
    expect(accessInfo('av-moche', data, model)).not.toBeNull()
  })
})
