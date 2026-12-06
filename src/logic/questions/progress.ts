import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { MapTarget } from '../explore.ts'
import type { Answer, Difficulty, Question, QuestionType } from './types.ts'

// Registro de intentos: cada respuesta se guarda en el navegador de la persona
// (localStorage), sin cuentas. El formato lleva número de versión para poder
// migrarlo más adelante (por ejemplo, a una cuenta en la nube) sin perder nada.
// La Fase 5 (campaña, racha, mapa de calor) se construye leyendo estos intentos.

export const PROGRESS_VERSION = 1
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
  /** De qué trataba (calles, lugares, esquinas): base del mapa de calor de la Fase 5. */
  about: Question['about']
}

export interface ProgressDataV1 {
  version: 1
  attempts: AttemptV1[]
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

/** Como mucho se guardan los últimos 5000 intentos (el navegador tiene un límite de espacio). */
const MAX_ATTEMPTS = 5000

interface ProgressState extends ProgressDataV1 {
  addAttempt: (attempt: AttemptV1) => void
  clear: () => void
}

export const useProgress = create<ProgressState>()(
  persist(
    (set) => ({
      version: PROGRESS_VERSION,
      attempts: [],
      addAttempt: (attempt) => set((s) => ({ attempts: [...s.attempts, attempt].slice(-MAX_ATTEMPTS) })),
      clear: () => set({ attempts: [] }),
    }),
    {
      name: PROGRESS_KEY,
      version: PROGRESS_VERSION,
      // Solo se guardan los datos (no las funciones).
      partialize: (s): ProgressDataV1 => ({ version: 1, attempts: s.attempts }),
      // Si algún día cambia el formato, aquí se convierte lo viejo al nuevo.
      migrate: (saved) => saved as ProgressDataV1,
    },
  ),
)
