import * as data from '../data/index.ts'
import { buildCityMap } from './cityMap.ts'
import type { QuizContext } from './questions/types.ts'

// El mapa de la ciudad armado una sola vez (Ajustes 2, Paso 6) para la portada, Aprender,
// Practicar y las rondas: todos usan los mismos datos (con edificios y puntos de referencia).
// Explorar arma el suyo con las mismas piezas en su pantalla.

export const appModel = buildCityMap({ ...data, areas: data.mapAreas, buildings: data.landmarkBuildings, references: data.referencePoints })

/** Lo que necesitan los generadores de preguntas: los datos y el mapa. */
export const quizCtx: QuizContext = { data, model: appModel }
