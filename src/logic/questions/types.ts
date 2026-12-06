import type { CityMapModel } from '../cityMap.ts'
import type { ExploreData, MapTarget } from '../explore.ts'
import type { PerspectiveId } from '../perspective.ts'

// Forma de una pregunta del motor (Fase 3). Solo datos: la pantalla decide cómo mostrarla.
// Cada pregunta la arma un "generador" a partir del grafo (calles, esquinas, cuadras,
// lugares y entradas); ninguna está escrita a mano.

export type QuestionType = 'escalera' | 'cruces' | 'flechas' | 'quien-soy' | 'verdadero-falso' | 'detective' | 'brujula'

export type Difficulty = 'facil' | 'medio' | 'dificil'

export const QUESTION_TYPES: QuestionType[] = ['escalera', 'cruces', 'flechas', 'quien-soy', 'verdadero-falso', 'detective', 'brujula']

export const TYPE_LABELS: Record<QuestionType, string> = {
  escalera: 'Escalera',
  cruces: 'Cruces',
  flechas: 'Flechas',
  'quien-soy': '¿Quién soy?',
  'verdadero-falso': 'Verdadero o falso',
  detective: 'Detective',
  brujula: 'Brújula',
}

export const DIFFICULTY_LABELS: Record<Difficulty, string> = { facil: 'Fácil', medio: 'Medio', dificil: 'Difícil' }

export interface Option {
  id: string
  label: string
}

/** Cómo se responde. */
export type QuestionBody =
  /** Elegir una opción (answer = id de la opción correcta). */
  | { mode: 'choice'; options: Option[]; answer: string }
  /** Verdadero o falso. */
  | { mode: 'truefalse'; answer: boolean }
  /** Ordenar arrastrando (items vienen mezclados; answer = ids en el orden correcto). */
  | { mode: 'order'; items: Option[]; answer: string[] }
  /** Tocar el mapa (una esquina o un lugar). */
  | { mode: 'map'; accept: 'corner' | 'landmark'; answer: MapTarget }

/** Una respuesta de la persona, según el modo. */
export type Answer = string | boolean | string[] | MapTarget

export interface Question {
  /**
   * Identificador ESTABLE: los mismos datos dan siempre el mismo id
   * (p. ej. "cruces:entre:pizarro:orbegoso:junin"). Sirve para el progreso.
   */
  id: string
  type: QuestionType
  difficulty: Difficulty
  prompt: string
  /** Detective: pistas que se revelan de a una. */
  clues?: string[]
  body: QuestionBody
  /** Explicación corta que se muestra después de responder. */
  explanation: string
  /** Lo que el mapa resalta al responder. */
  reveal: MapTarget[]
  /**
   * Cómo se ve el mapa MIENTRAS se responde: perspectiva, ¿con nombres de calles?, ¿con
   * íconos de lugares? (se apagan cuando regalarían la respuesta). Al responder, todo se ve.
   */
  map?: { perspective: PerspectiveId; names: boolean; places: boolean }
  /** De qué trata: calles, lugares y esquinas (para el progreso por tema en la Fase 5). */
  about: { streets: string[]; landmarks: string[]; corners: string[] }
  /** Datos con los que se generó (las pruebas los usan para comprobarla por otro camino). */
  params: Record<string, string | number>
}

/** Lo que necesita un generador: los datos del mapa y su dibujo en metros. */
export interface QuizContext {
  data: ExploreData
  model: CityMapModel
}

/** Un generador: con un sorteo y una dificultad devuelve una pregunta (o null si ese sorteo no sirvió). */
export type Generator = (ctx: QuizContext, rng: Rng, difficulty: Difficulty) => Question | null

/** Números al azar "con semilla": la misma semilla da siempre la misma secuencia. */
export interface Rng {
  /** Número entre 0 (incluido) y 1 (excluido). */
  next: () => number
}
