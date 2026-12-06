// Tipos del mapa. Un "tipo" describe qué campos tiene cada dato;
// TypeScript avisa si a algún dato le falta un campo o tiene un valor inválido.
//
// Coordenadas: píxeles de la imagen original referencia/mapa-centro.png
// (x crece hacia la derecha, y crece hacia abajo). Las palabras "arriba",
// "abajo", "izquierda" y "derecha" se refieren SIEMPRE a la imagen,
// no a los puntos cardinales (en la imagen el norte apunta abajo-derecha).

/** De dónde sale un dato. */
export type Source = 'mapa' | 'confirmado-camila'

/** Tipo de vía. */
export type StreetKind = 'street' | 'avenue' | 'pedestrian'

/** Eje de la calle en la imagen; "ring" es el anillo de la Av. España. */
export type StreetAxis = 'horizontal' | 'vertical' | 'ring'

/**
 * Sentido de la calle completa, según la flecha de la imagen.
 * - left/right/up/down: un solo sentido (← → ↑ ↓)
 * - twoway: doble sentido
 * - pedestrian: peatonal
 * - mixed: cambia según el tramo (ver sus cuadras en segments.ts)
 */
export type StreetDirection =
  | 'left'
  | 'right'
  | 'up'
  | 'down'
  | 'twoway'
  | 'pedestrian'
  | 'mixed'

export interface Street {
  id: string
  name: string
  kind: StreetKind
  axis: StreetAxis
  /** Posición: horizontales 1..8 de arriba abajo; verticales 1..7 de izquierda a derecha; anillo 0. */
  order: number
  direction: StreetDirection
  source: Source
  /** Aclaración opcional (por ejemplo, por qué una calle es "mixed"). */
  note?: string
}

/** Esquina: punto donde se cruzan dos o más calles (nodo del grafo). */
export interface Intersection {
  id: string
  /** Ids de las calles que pasan por esta esquina. */
  streets: string[]
  x: number
  y: number
}

/**
 * Cómo se circula por una cuadra.
 * - oneway: solo se va de "from" a "to"
 * - twoway: en ambos sentidos
 * - pedestrian: solo a pie (un auto no puede recorrerla a lo largo)
 */
export type SegmentFlow = 'oneway' | 'twoway' | 'pedestrian'

/** Cuadra: tramo de una calle entre dos esquinas vecinas (arista del grafo). */
export interface Segment {
  id: string
  streetId: string
  from: string
  to: string
  flow: SegmentFlow
  source: Source
}

export type LandmarkCategory =
  | 'church'
  | 'school'
  | 'square'
  | 'shop'
  | 'service'
  | 'culture'
  | 'government'
  | 'health'
  | 'sport'

/** Lugar de referencia. Su posición es la del ÍCONO en la imagen. */
export interface Landmark {
  id: string
  name: string
  category: LandmarkCategory
  /** Calles que rodean su manzana. */
  streets: string[]
  x: number
  y: number
  source: Source
}

/** Lado del óvalo en la imagen. */
export type ImageSide = 'top' | 'bottom' | 'left' | 'right'

/** Avenida (o jirón) que sale del óvalo; solo como punto de entrada. */
export interface EntryPoint {
  id: string
  name: string
  kind: 'avenue' | 'jiron'
  /** Esquina del anillo donde nace. */
  intersectionId: string
  side: ImageSide
  /** Calle interior de la que es continuación, si la hay. */
  continuationOf?: string
  /** Punto exterior aproximado hacia donde se aleja (para dibujarla). */
  outerX: number
  outerY: number
  source: Source
}

export interface MapMeta {
  imageFile: string
  imageWidth: number
  imageHeight: number
  /** Ángulo del norte en grados, en sentido horario desde "arriba" de la imagen. */
  northAngleDeg: number
}

/** Duda sobre los datos (las mismas que DUDAS.md, en formato que el código entiende). */
export interface Doubt {
  id: string
  /** "duda": duda de lectura del mapa. "osm": diferencia con OpenStreetMap. */
  kind: 'duda' | 'osm'
  status: 'pending' | 'resolved'
  title: string
  /** Decisión tomada (si está resuelta) o descripción de la diferencia. */
  detail: string
  source?: Source
  /** Elementos del mapa a resaltar. */
  streetIds?: string[]
  intersectionIds?: string[]
  segmentIds?: string[]
  landmarkIds?: string[]
}
