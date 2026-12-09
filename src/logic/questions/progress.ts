import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { MapTarget } from '../explore.ts'
import type { Answer, Difficulty, Question, QuestionType } from './types.ts'

// Registro de intentos: cada respuesta se guarda en el navegador de la persona
// (localStorage), sin cuentas. El formato lleva número de versión para poder
// migrarlo más adelante (por ejemplo, a una cuenta en la nube) sin perder nada.
// La Fase 7 (campaña, racha, mapa de calor) se construye leyendo estos intentos.
// Versión 2 (Fase 4, Paso 4): además de los intentos, qué lecciones de "Aprender" terminaste.
// Versión 3 (Fase 6, Paso B): las calles y los lugares que viste en el recorrido guiado, y
// si lo terminaste o lo saltaste ("Ya conozco el centro").

export const PROGRESS_VERSION = 3
export const PROGRESS_KEY = 'intramuros-progreso'

/** Un intento: una pregunta, lo que respondió la persona y si estuvo bien. */
export interface AttemptV1 {
  /** Id estable de la pregunta (los mismos datos dan el mismo id). */
  questionId: string
  type: QuestionType
  difficulty: Difficulty
  /** Ronda a la que pertenece (para el resumen). */
  sessionId: string
  /** Momento de la respuesta (ISO 8601, por ejemplo "2026-12-06T15:30:00.000Z"). */
  answeredAt: string
  answer: Answer
  correct: boolean
  /** Milisegundos que tardó en responder. */
  ms: number
  /** Detective: cuántas pistas vio antes de responder. */
  cluesSeen?: number
  /** De qué trataba (calles, lugares, esquinas): base del mapa de calor de la Fase 7. */
  about: Question['about']
}

export interface ProgressDataV1 {
  version: 1
  attempts: AttemptV1[]
}

/** Una lección terminada (se guarda por el id de la lección, por ejemplo "ovalo"). */
export interface LessonRecordV2 {
  /** Primera vez que la terminaste (ISO 8601). */
  firstDoneAt: string
  /** Última vez que la terminaste. */
  lastDoneAt: string
  /** Mejor resultado en sus 3 preguntas. */
  bestCorrect: number
  total: number
}

export interface ProgressDataV2 {
  version: 2
  attempts: AttemptV1[]
  lessons: Record<string, LessonRecordV2>
}

/** Lo visto en el recorrido guiado: id de la calle o del lugar → primera vez que lo viste (ISO 8601). */
export interface SeenV3 {
  streets: Record<string, string>
  places: Record<string, string>
}

/** El recorrido guiado: cuántas veces lo terminaste y si elegiste "Ya conozco el centro". */
export interface TourRecordV3 {
  finished: number
  lastFinishedAt: string | null
  skippedAt: string | null
}

export interface ProgressDataV3 {
  version: 3
  attempts: AttemptV1[]
  lessons: Record<string, LessonRecordV2>
  seen: SeenV3
  tour: TourRecordV3
}

export const emptySeen = (): SeenV3 => ({ streets: {}, places: {} })
export const emptyTour = (): TourRecordV3 => ({ finished: 0, lastFinishedAt: null, skippedAt: null })

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

/** Convierte lo guardado con una versión vieja al formato actual (sin perder intentos ni lecciones). */
export function migrateProgress(saved: unknown, fromVersion: number): ProgressDataV3 {
  const old = (saved ?? {}) as Partial<ProgressDataV3>
  const attempts = Array.isArray(old.attempts) ? old.attempts : []
  // La versión 1 no tenía lecciones.
  const lessons = fromVersion >= 2 && isRecord(old.lessons) ? old.lessons : {}
  // Las versiones 1 y 2 no tenían recorrido: empieza vacío.
  const seen = fromVersion >= 3 && isRecord(old.seen) && isRecord(old.seen.streets) && isRecord(old.seen.places) ? old.seen : emptySeen()
  const tour = fromVersion >= 3 && isRecord(old.tour) ? { ...emptyTour(), ...old.tour } : emptyTour()
  return { version: 3, attempts, lessons, seen, tour }
}

/** Anota lo visto: guarda la fecha solo la primera vez (lo ya visto conserva su fecha). */
export function recordSeen(seen: SeenV3, streets: string[], places: string[], now = new Date()): SeenV3 {
  const at = now.toISOString()
  const add = (list: Record<string, string>, ids: string[]) => {
    const next = { ...list }
    for (const id of ids) next[id] ??= at
    return next
  }
  return { streets: add(seen.streets, streets), places: add(seen.places, places) }
}

/**
 * ¿Cuenta como COMPLETADA? (Fase 4, pulido final.) Con 2 de 3 aciertos o más (dos tercios).
 * Con menos, la lección queda "para repasar", pero no traba: se puede seguir con la siguiente.
 */
export function lessonPassed(correct: number, total: number): boolean {
  return total > 0 && correct * 3 >= total * 2
}

/** Estado de una lección en el camino de Aprender. */
export type LessonState = 'done' | 'review' | 'untried'
export function lessonState(record: LessonRecordV2 | undefined): LessonState {
  if (!record) return 'untried'
  return lessonPassed(record.bestCorrect, record.total) ? 'done' : 'review'
}

/** Anota una lección terminada: guarda la fecha y el mejor resultado. */
export function recordLesson(lessons: Record<string, LessonRecordV2>, lessonId: string, correct: number, total: number, now = new Date()): Record<string, LessonRecordV2> {
  const at = now.toISOString()
  const before = lessons[lessonId]
  return {
    ...lessons,
    [lessonId]: {
      firstDoneAt: before?.firstDoneAt ?? at,
      lastDoneAt: at,
      bestCorrect: Math.max(before?.bestCorrect ?? 0, correct),
      total,
    },
  }
}

/** Arma un intento a partir de una pregunta y una respuesta. */
export function makeAttempt(
  q: Question,
  answer: Answer,
  correct: boolean,
  info: { sessionId: string; ms: number; cluesSeen?: number; now?: Date },
): AttemptV1 {
  return {
    questionId: q.id,
    type: q.type,
    difficulty: q.difficulty,
    sessionId: info.sessionId,
    answeredAt: (info.now ?? new Date()).toISOString(),
    answer: typeof answer === 'object' && !Array.isArray(answer) ? ({ kind: answer.kind, id: answer.id } as MapTarget) : answer,
    correct,
    ms: Math.round(info.ms),
    ...(info.cluesSeen !== undefined && { cluesSeen: info.cluesSeen }),
    about: q.about,
  }
}

/** Lo que se practica en una ronda: un juego o la ronda mezclada. */
export type RoundKind = QuestionType | 'mezcla'

/**
 * Mejor resultado de cada juego en Practicar (Ajustes 2, Paso 6): se juntan los intentos por
 * ronda y cuentan solo las rondas completas (de `size` preguntas, fuera de las lecciones y del recorrido). Si
 * todas sus preguntas son de un juego, la ronda es de ese juego; si no, es una ronda mezclada.
 */
export function bestRounds(attempts: AttemptV1[], size: number): Partial<Record<RoundKind, { correct: number; total: number }>> {
  const rounds = new Map<string, AttemptV1[]>()
  for (const a of attempts) {
    // Las lecciones y las mini preguntas del recorrido guiado no son rondas de Practicar.
    if (a.sessionId.startsWith('leccion-') || a.sessionId.startsWith('recorrido-')) continue
    rounds.set(a.sessionId, [...(rounds.get(a.sessionId) ?? []), a])
  }
  const best: Partial<Record<RoundKind, { correct: number; total: number }>> = {}
  for (const list of rounds.values()) {
    if (list.length !== size) continue
    const kind: RoundKind = list.every((a) => a.type === list[0].type) ? list[0].type : 'mezcla'
    const correct = list.filter((a) => a.correct).length
    if (!best[kind] || correct > best[kind].correct) best[kind] = { correct, total: size }
  }
  return best
}

/** Como mucho se guardan los últimos 5000 intentos (el navegador tiene un límite de espacio). */
const MAX_ATTEMPTS = 5000

interface ProgressState extends ProgressDataV3 {
  addAttempt: (attempt: AttemptV1) => void
  finishLesson: (lessonId: string, correct: number, total: number) => void
  /** Recorrido guiado: al llegar a cada parada se anotan las calles y los lugares del tramo. */
  markSeen: (streets: string[], places: string[]) => void
  finishTour: () => void
  /** "Ya conozco el centro": la portada deja de proponer el recorrido. */
  skipTour: () => void
  clear: () => void
}

export const useProgress = create<ProgressState>()(
  persist(
    (set) => ({
      version: PROGRESS_VERSION,
      attempts: [],
      lessons: {},
      seen: emptySeen(),
      tour: emptyTour(),
      addAttempt: (attempt) => set((s) => ({ attempts: [...s.attempts, attempt].slice(-MAX_ATTEMPTS) })),
      finishLesson: (lessonId, correct, total) => set((s) => ({ lessons: recordLesson(s.lessons, lessonId, correct, total) })),
      markSeen: (streets, places) => set((s) => ({ seen: recordSeen(s.seen, streets, places) })),
      finishTour: () => set((s) => ({ tour: { ...s.tour, finished: s.tour.finished + 1, lastFinishedAt: new Date().toISOString() } })),
      skipTour: () => set((s) => ({ tour: { ...s.tour, skippedAt: s.tour.skippedAt ?? new Date().toISOString() } })),
      clear: () => set({ attempts: [], lessons: {}, seen: emptySeen(), tour: emptyTour() }),
    }),
    {
      name: PROGRESS_KEY,
      version: PROGRESS_VERSION,
      // Solo se guardan los datos (no las funciones).
      partialize: (s): ProgressDataV3 => ({ version: 3, attempts: s.attempts, lessons: s.lessons, seen: s.seen, tour: s.tour }),
      // Cuando cambia el formato, aquí se convierte lo viejo al nuevo (de la versión 1 o 2 a la 3).
      migrate: (saved, fromVersion) => migrateProgress(saved, fromVersion),
    },
  ),
)
