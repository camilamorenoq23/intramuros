import * as data from '../data/index.ts'
import { buildCityMap } from './cityMap.ts'
import type { PerspectiveId } from './perspective.ts'
import type { QuizContext } from './questions/types.ts'

// El mapa de la ciudad armado una sola vez (Ajustes 2, Paso 6) para la portada, Aprender,
// Practicar, las rondas y el recorrido: todos usan los mismos datos (con edificios y puntos de referencia).
// Explorar arma el suyo con las mismas piezas en su pantalla.

/**
 * Accesos que se ven SOLO en Explorar (decisión de Camila, Fase 7, Paso A): la Av. Moche. Fuera de
 * Explorar (lecciones, preguntas, recorrido) no tiene marca, nombre ni lugar en el selector.
 */
export const EXPLORE_ONLY_ACCESSES: ReadonlySet<string> = new Set(['av-moche'])

/** Los accesos que se ven fuera de Explorar. */
export const guidedAccesses = data.accesses.filter((a) => !EXPLORE_ONLY_ACCESSES.has(a.id))

/** Los datos de todo lo que no es Explorar: los mismos, sin los accesos de solo Explorar. */
export const guidedData = { ...data, accesses: guidedAccesses }

export const appModel = buildCityMap({ ...guidedData, areas: data.mapAreas, buildings: data.landmarkBuildings, references: data.referencePoints })

/** Lo que necesitan los generadores de preguntas: los datos y el mapa. */
export const quizCtx: QuizContext = { data: guidedData, model: appModel }

/**
 * La perspectiva guardada, para usarla fuera de Explorar: si era un acceso de solo Explorar
 * (alguien eligió la Av. Moche en Explorar), las lecciones empiezan en "Norte arriba".
 */
export const guidedPerspective = (p: PerspectiveId): PerspectiveId =>
  p.startsWith('entry:') && EXPLORE_ONLY_ACCESSES.has(p.slice(6)) ? 'north' : p
