import type { CityMapModel } from '../cityMap.ts'
import type { ExploreData, MapTarget } from '../explore.ts'
import type { PerspectiveId } from '../perspective.ts'

// Forma de una pregunta del motor (Fase 3). Solo datos: la pantalla decide cómo mostrarla.
// Cada pregunta la arma un "generador" a partir del grafo (calles, esquinas, cuadras,
// lugares y entradas); ninguna está escrita a mano.

export type QuestionType = 'escalera' | 'cruces' | 'flechas' | 'quien-soy' | 'verdadero-falso' | 'detective' | 'brujula' | 'ubicalo' | 'foto'

export type Difficulty = 'facil' | 'medio' | 'dificil'

export const QUESTION_TYPES: QuestionType[] = ['escalera', 'cruces', 'flechas', 'quien-soy', 'verdadero-falso', 'detective', 'brujula', 'ubicalo', 'foto']

export const TYPE_LABELS: Record<QuestionType, string> = {
  escalera: 'Escalera',
  cruces: 'Cruces',
  flechas: 'Flechas',
  'quien-soy': '¿Quién soy?',
  'verdadero-falso': 'Verdadero o falso',
  detective: 'Detective',
  brujula: 'Brújula',
  ubicalo: 'Ubícalo',
  foto: 'Reconócelo por la foto',
}

/** Qué haces en cada tipo (para el menú de "Practicar"). */
export const TYPE_DESCRIPTIONS: Record<QuestionType, string> = {
  escalera: 'Ordena calles paralelas, de un lado del óvalo al otro.',
  cruces: 'Di qué calle cruza a otra y toca esquinas en el mapa.',
  flechas: 'Di hacia qué lado van los autos en cada calle.',
  'quien-soy': 'Adivina un lugar con pistas.',
  'verdadero-falso': 'Decide si una frase sobre el centro es verdad.',
  detective: 'Descubre una esquina: con menos pistas, más puntos.',
  brujula: 'Entra por una avenida y di qué te queda a la izquierda o a la derecha.',
  ubicalo: 'Encuentra calles y manzanas en el mapa.',
  foto: 'Mira la foto de un lugar y descubre cuál es y dónde está.',
}

/**
 * Un ejemplo corto de cada tipo (para el menú de "Practicar").
 * questions.test.ts revisa contra los datos los que afirman algo.
 */
export const TYPE_EXAMPLES: Record<QuestionType, string> = {
  escalera: 'Ordena: Grau, Bolívar, Pizarro.',
  cruces: '¿Qué calle cruza Pizarro entre Orbegoso y Junín?',
  flechas: '¿Hacia qué lado van los autos en Bolívar?',
  'quien-soy': 'Estoy frente a la Plaza de Armas, sobre Orbegoso. ¿Quién soy?',
  'verdadero-falso': '«Por el Jr. Atahualpa se puede entrar en auto al centro.»',
  detective: 'Pista 1: está sobre Pizarro. Pista 2: toca la Plaza de Armas…',
  brujula: 'Entras por la Av. Larco: ¿la Plaza de Armas te queda a la izquierda o a la derecha?',
  ubicalo: 'Toca en el mapa la calle Independencia.',
  foto: 'Mira la foto: ¿es la Catedral, La Merced, San Agustín o Santo Domingo?',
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
  /**
   * Ordenar arrastrando (items vienen mezclados; answer = ids en el orden correcto).
   * ends = qué va al principio y qué al final de la lista ("Más cerca de la Av. Larco"…).
   */
  | { mode: 'order'; items: Option[]; answer: string[]; ends: [string, string] }
  /** Tocar el mapa: una esquina, una calle o una manzana. */
  | { mode: 'map'; accept: 'corner' | 'street' | 'block'; answer: MapTarget }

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
  /** Reconócelo por la foto: el lugar cuya foto se muestra (sin su nombre), con su crédito debajo. */
  photo?: string
  /** Detective: pistas que se revelan una por una. */
  clues?: string[]
  body: QuestionBody
  /** Aclaración corta que acompaña al enunciado (por ejemplo, qué es "a tu izquierda"). */
  hint?: string
  /** Explicación corta que se muestra después de responder. */
  explanation: string
  /** Lo que el mapa resalta al responder. */
  reveal: MapTarget[]
  /**
   * Cómo se ve el mapa MIENTRAS se responde: perspectiva, ¿con nombres de calles?, ¿con
   * íconos de lugares? (se apagan cuando regalarían la respuesta), y algo resaltado desde
   * el principio (Ubícalo fácil: la calle cuyo nombre hay que elegir). Al responder, todo se ve.
   * La perspectiva siempre es una entrada: con "Norte arriba" las calles quedan en diagonal.
   * `fixedView`: la pregunta depende de esa entrada (Brújula, Escalera difícil: "a tu izquierda");
   * en las lecciones, el mapa empieza ahí aunque la persona haya elegido otra perspectiva.
   */
  map?: { perspective: PerspectiveId; names: boolean; places: boolean; highlight?: MapTarget; fixedView?: boolean }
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
