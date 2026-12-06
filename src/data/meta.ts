import type { MapMeta } from './types.ts'

// Datos generales del mapa de referencia.
export const mapMeta: MapMeta = {
  imageFile: 'referencia/mapa-centro.png',
  imageWidth: 2500,
  imageHeight: 2875,
  // Según la brújula de la imagen, el norte apunta abajo-derecha:
  // 135° en sentido horario desde "arriba". Se usará para rotar en la Fase 2.
  northAngleDeg: 135,
}
