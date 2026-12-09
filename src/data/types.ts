// Tipos del mapa. Un "tipo" describe qué campos tiene cada dato;
// TypeScript avisa si a algún dato le falta un campo o tiene un valor inválido.
//
// Dos sistemas de coordenadas:
// - x, y: píxeles de la imagen original referencia/mapa-centro.png (el "esquema";
//   x crece hacia la derecha, y hacia abajo). Las palabras "arriba", "abajo",
//   "izquierda" y "derecha" se refieren SIEMPRE a la imagen, no a los puntos
//   cardinales (en la imagen el norte apunta abajo-derecha).
// - lat, lon: coordenadas reales (latitud y longitud), tomadas de OpenStreetMap
//   (© OpenStreetMap contributors, ODbL).

/** Punto en coordenadas reales. */
export interface LatLon {
  lat: number
  lon: number
}

/**
 * De dónde sale un dato.
 * - mapa: la imagen de referencia
 * - confirmado-camila: Camila confirmó la realidad (manda sobre la imagen)
 * - osm: OpenStreetMap (manda en los bordes del óvalo, donde la imagen se aprieta)
 */
export type Source = 'mapa' | 'confirmado-camila' | 'osm'

/** Tipo de vía. */
export type StreetKind = 'street' | 'avenue' | 'pedestrian'

/** Eje de la calle en la imagen; "ring" es el anillo de la Av. España. */
export type StreetAxis = 'horizontal' | 'vertical' | 'ring'

/**
 * Sentido general de la calle, según la flecha de la imagen.
 * - left/right/up/down: un solo sentido (← → ↑ ↓). Puede tener cuadras de
 *   doble sentido como excepción, siempre con fuente distinta de "mapa".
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
export interface Intersection extends LatLon {
  id: string
  /** Ids de las calles que pasan por esta esquina. */
  streets: string[]
  /** Posición en la imagen (esquema). */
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
  | 'university'
  | 'square'
  | 'walk'
  | 'shop'
  | 'bank'
  | 'service'
  | 'culture'
  | 'museum'
  | 'casona'
  | 'government'
  | 'justice'
  | 'health'
  | 'sport'

/**
 * Foto de un lugar (Fase 5): siempre de Wikimedia Commons (licencia abierta y con el
 * crédito de su autor), nunca de Google Maps.
 */
export interface PlacePhoto {
  /** Copia local de 800 px (public/fotos/<id>.webp), para que funcione sin internet. */
  url: string
  author: string
  /** "CC BY-SA 4.0", "CC0"… (vacío en las fotos propias de Camila). */
  license: string
  licenseUrl?: string
  /** Página de la foto en su sitio (Wikimedia Commons o Flickr). */
  source?: string
  /** De dónde sale: Wikimedia Commons, Flickr o foto propia. */
  provider: 'commons' | 'flickr' | 'propia'
  width?: number
  height?: number
  /**
   * Encuadre (Fase 5, cierre): el punto de la foto que debe quedar a la vista, en % (0 a 100;
   * sin dato, el centro). El archivo NO se recorta: solo se elige qué parte se muestra.
   */
  focusX?: number
  focusY?: number
  /** 'contain': se muestra la foto entera, con bordes (cuando la fachada no cabe en ningún recorte). */
  fit?: 'contain'
}

/**
 * Campos opcionales para la Fase 5 (fichas de lugares). La foto y la descripción se guardan aparte (src/data/photos.ts y src/data/descriptions.ts).
 * - description: descripción con palabras propias (no copiada de Wikipedia)
 * - photo: foto (Wikimedia Commons, Flickr o propia) con su crédito (hoy vienen de src/data/photos.ts)
 * - wikidata / commons: etiquetas "wikidata" y "wikimedia_commons" de OSM, si las tiene
 */
export interface PlaceCard {
  description?: string
  photo?: PlacePhoto
  wikidata?: string
  commons?: string
  /** Dirección según OSM (addr:street / addr:housenumber), tal cual figura allí. */
  osmAddress?: { street: string; housenumber?: string }
}

/**
 * Lugar que entra a las preguntas (Fase 4, Paso 3: lista decidida por Camila).
 * Su posición (lat, lon) y su forma salen de OSM; se genera con `npm run osm:places`
 * (scripts/osm-places.ts). x, y = la misma posición llevada a la imagen, solo para comparar.
 */
export interface Landmark extends LatLon, PlaceCard {
  id: string
  name: string
  category: LandmarkCategory
  /** Otros nombres con los que se lo busca (por ejemplo, "Plaza Mayor"). */
  aliases?: string[]
  /** Calles que rodean su manzana. Un paseo (category 'walk'): la calle y las que lo cortan. */
  streets: string[]
  x: number
  y: number
  source: Source
  /** Elemento de OSM del que sale (por ejemplo, "way/554533410"). */
  osmId?: string
  /** Nombre con el que figura en OSM, si es distinto. */
  osmName?: string
  /** Si es una plaza: id de su área en geometry.ts, cuando no coincide con su id. */
  areaId?: string
  /** Lugar principal: se ve también con el mapa alejado (los demás, al acercar). */
  major?: boolean
  /** Grupo del lugar (hoy todos son "essential"). */
  group: LandmarkGroup
}

/**
 * Punto de referencia (Fase 4, Paso 3): ayuda a orientarse, pero NO entra a las preguntas.
 * - building: edificio o terreno con su forma de OSM (estadio, centro comercial...)
 * - wall: tramo de la antigua muralla
 * - gate: resto de una portada de la muralla
 * - bastion: baluarte de la muralla
 */
export type ReferenceKind = 'building' | 'wall' | 'gate' | 'bastion'

export interface ReferencePoint extends LatLon, PlaceCard {
  id: string
  name: string
  kind: ReferenceKind
  aliases?: string[]
  /** Contorno real (polígono cerrado), si OSM lo tiene. */
  points?: LatLon[]
  osmId?: string
  osmName?: string
  /** ¿Está dentro del óvalo (dentro de la Av. España)? */
  inside: boolean
  source: Source
  note?: string
}

/** Grupos de lugares. */
export type LandmarkGroup = 'essential'

/** Nombre de cada grupo para mostrar. */
export const LANDMARK_GROUP_LABELS: Record<LandmarkGroup, string> = { essential: 'Esenciales' }

/** Lado del óvalo en la imagen. */
export type ImageSide = 'top' | 'bottom' | 'left' | 'right'

/** Avenida, jirón o calle que sale del óvalo; solo como punto de entrada. */
export interface EntryPoint {
  id: string
  name: string
  kind: 'avenue' | 'jiron' | 'calle'
  /**
   * Jerarquía de su nombre en el mapa (Fase 4, pulido final): las PRINCIPALES llevan nombre
   * siempre; las SECUNDARIAS muestran solo su marca y su nombre aparece al acercar.
   */
  rank: 'major' | 'minor'
  /** Esquina del anillo donde nace. */
  intersectionId: string
  side: ImageSide
  /** Calle interior de la que es continuación, si la hay. */
  continuationOf?: string
  /** Punto exterior aproximado hacia donde se aleja, en la imagen (para dibujarla). */
  outerX: number
  outerY: number
  /** Punto real de la avenida, unos 150 m afuera del anillo (desde OSM). */
  outerLat: number
  outerLon: number
  source: Source
}

/**
 * Acceso a la Av. España (Fase 4, Paso 2): una vía de afuera que llega a la Av. España
 * pero no sigue hacia el centro. No es una portada. Se genera desde OSM (osm-accesses.ts).
 */
export interface RingAccess extends LatLon {
  id: string
  name: string
  kind: 'avenue' | 'jiron'
  /** Punto real de la vía ~130 m afuera (para su dirección). */
  outerLat: number
  outerLon: number
  /** 'arrive': solo llega a la Av. España; 'leave': solo sale de ella; 'twoway': las dos cosas. */
  flow: 'arrive' | 'leave' | 'twoway'
  /** Esquinas del anillo a cada lado del acceso, en el orden del óvalo. */
  between: [string, string]
  /** Si llega justo a una esquina del anillo, esa esquina. */
  atCorner?: string
  /** Vías de OSM que lo forman (para revisar). */
  osmWays: number[]
  source: Source
}

/**
 * Tipo de área con forma propia (Fase 2, para dibujar).
 * - square: plaza o plazuela (piso de plaza)
 * - park: parque o jardín público
 * - grass: parche de pasto dentro de una plaza o parque
 * - median: jardín en la berma central de la Av. España
 * - monument: base de un monumento
 * - fountain: pileta
 */
export type AreaKind = 'square' | 'park' | 'grass' | 'median' | 'monument' | 'fountain'

/** Área con su forma real (polígono cerrado: primer punto = último). */
export interface MapArea {
  id: string
  name?: string
  kind: AreaKind
  /** Elemento de OpenStreetMap del que sale, por ejemplo "way/28764769". */
  osmId: string
  points: LatLon[]
  source: Source
  /** Aclaración opcional (por ejemplo, de dónde sale el nombre). */
  note?: string
}

/** Forma real del edificio (o terreno) de un lugar, para dibujarlo dentro de su manzana. */
export interface LandmarkBuilding {
  landmarkId: string
  osmId: string
  /** Nombre con el que figura en OSM. */
  osmName: string
  points: LatLon[]
  source: Source
}

/**
 * Línea con su forma real.
 * - footway: camino peatonal dentro de una plaza o parque
 * - carriageway: una calzada de una calle con dos calzadas separadas
 *   (sus puntos van EN EL SENTIDO DEL TRÁNSITO)
 * - context: calle FUERA del óvalo, solo para orientarse (se dibuja tenue)
 */
export interface MapLine {
  id: string
  kind: 'footway' | 'carriageway' | 'context'
  /** Solo calles de afuera: principal (avenida) o secundaria. */
  rank?: 'major' | 'minor'
  /** Calle a la que pertenece (solo calzadas). */
  streetId?: string
  osmId: string
  points: LatLon[]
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
  /** Por qué se decidió así. */
  reason?: string
  source?: Source
  /** Elementos del mapa a resaltar. */
  streetIds?: string[]
  intersectionIds?: string[]
  segmentIds?: string[]
  landmarkIds?: string[]
}
