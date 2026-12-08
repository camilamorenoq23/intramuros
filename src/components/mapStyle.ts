import { ICON_NAVY } from './glyphs.ts'

// Colores del mapa (en el estilo de la imagen de referencia).
export const MAP_STYLE = {
  background: '#f4ecdf',
  street: '#fdfaf3',
  pedestrian: '#e2bf82',
  pedestrianLine: '#b88d4a',
  block: '#a32f2a',
  squareFloor: '#efe4cc',
  grass: '#86b96a',
  park: '#a4cd85',
  median: '#d6d9b3',
  monument: '#ddd1b8',
  fountain: '#8fc6df',
  footway: '#f8f2e2',
  arrow: '#1d1d1f',
  text: '#17171a',
  entryText: '#5d4c3b',
  /** Marca de las portadas (entradas): tono de adobe oscuro. */
  portal: '#6b4a2f',
  /** Arco dibujado dentro de la marca de la portada. */
  portalArch: '#ffffff',
  icon: ICON_NAVY,
  labelBox: '#ffffff',
  building: '#c4574e',
  buildingEdge: '#f0d2cc',
  areaText: '#3f6b2f',
  outsideStreet: '#faf6ee',
  outsideMinor: '#f8f2e7',
  outsideArea: '#e9dfcc',
  outsideText: '#a8977f',
  /** Lo seleccionado. */
  highlight: '#ffc93c',
  highlightEdge: '#1f2d4d',
  highlightFill: 'rgba(255, 214, 102, 0.28)',
  /** Espacio en blanco del modo fantasma. */
  ghost: '#ffffff',
  ghostEdge: '#1f2d4d',
}

export const MAP_FONT = "'Segoe UI', Inter, Roboto, 'Helvetica Neue', Arial, sans-serif"

export type MapPalette = Partial<typeof MAP_STYLE>

/**
 * Cambia los colores del mapa (lo usa la página interna #estilos para probar las
 * direcciones de identidad visual). Devuelve una función que deja los colores de antes.
 */
export function setMapPalette(palette: MapPalette): () => void {
  const before = { ...MAP_STYLE }
  Object.assign(MAP_STYLE, palette)
  return () => {
    Object.assign(MAP_STYLE, before)
  }
}
