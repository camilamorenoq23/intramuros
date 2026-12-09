// Punto único de entrada a los datos del mapa: el resto de la app importa desde aquí.
export * from './types.ts'
export { mapMeta } from './meta.ts'
export { streets } from './streets.ts'
export { intersections } from './intersections.ts'
export { segments } from './segments.ts'
export { landmarks, landmarkBuildings } from './landmarks.ts'
export { referencePoints } from './referencePoints.ts'
export { confirmedAddresses } from './confirmedAddresses.ts'
export { entries } from './entries.ts'
export { accesses } from './accesses.ts'
export { doubts } from './doubts.ts'
export {
  ringShape,
  plazuelaElRecreoShape,
  mapAreas,
  footways,
  carriageways,
  contextLines,
} from './geometry.ts'
