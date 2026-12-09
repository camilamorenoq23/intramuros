// Colores del mapa, con la identidad "Ciudad amurallada" (Fase 4): manzanas de adobe rojizo,
// calles de cal y portadas del color de la muralla. La prueba de contraste está en
// src/components/identity/theme.test.ts.
export const MAP_STYLE = {
  background: '#efe6d8',
  street: '#fffaf2',
  /** Pizarro peatonal: adoquines de piedra (no se destaca: solo cuando se selecciona). */
  pedestrian: '#e8dcc8',
  pedestrianLine: '#b9a283',
  /** Nombre del Paseo Peatonal Pizarro, escrito sobre los adoquines. */
  walkText: '#5e4a33',
  block: '#9c3d2a',
  squareFloor: '#efe4cc',
  grass: '#86b96a',
  park: '#a4cd85',
  median: '#d6d9b3',
  monument: '#ddd1b8',
  fountain: '#8fc6df',
  footway: '#f8f2e2',
  arrow: '#22180f',
  text: '#22180f',
  entryText: '#3a2a1e',
  /** Nombres de los accesos a la Av. España: más suaves que los de las portadas. */
  accessText: '#6b5a4a',
  /** Marca de las portadas (entradas): el color de la muralla. */
  portal: '#4a3426',
  /** Arco dibujado dentro de la marca de la portada (ocre). */
  portalArch: '#f2c879',
  /** Señal junto a la portada (Fase 4, Ajustes): ENTRADA (verde, la flecha entra al óvalo)… */
  portalIn: '#2e6b3f',
  /** …y SALIDA (almagre, la flecha sale). Las de doble sentido usan el color de la muralla. */
  portalOut: '#a8391b',
  icon: '#4a3426',
  labelBox: '#ffffff',
  building: '#b55a44',
  buildingEdge: '#f2d9cf',
  areaText: '#3f6b2f',
  outsideStreet: '#f8f2e8',
  outsideMinor: '#f4ede1',
  outsideArea: '#e6dac7',
  outsideText: '#9a8770',
  /** Puntos de referencia (Fase 4, Paso 3): forma de los de adentro del óvalo y nombres. */
  referenceBuilding: '#7a3426',
  referenceText: '#5a4636',
  /** Restos de la muralla (tramo, portada, baluarte): el color de la muralla. */
  wallRemain: '#4a3426',
  /** Lo seleccionado. */
  highlight: '#f2b134',
  highlightEdge: '#22180f',
  highlightFill: 'rgba(242, 177, 52, 0.3)',
  /** Espacio en blanco del modo fantasma. */
  ghost: '#ffffff',
  ghostEdge: '#4a3426',
}

export const MAP_FONT = "'Segoe UI', Inter, Roboto, 'Helvetica Neue', Arial, sans-serif"
