import type { MapPalette } from '../mapStyle.ts'

// Identidad visual (Fase 4, Paso 3): las 3 direcciones propuestas, como DATOS.
// La página interna #estilos las muestra aplicadas a la portada, Explorar y una pregunta.
// Todavía no cambian la app: Camila elige una (o una mezcla) y después se aplica.

export type DirectionId = 'a' | 'b' | 'c'

export interface Font {
  family: string
  /** Para pedirla a Google Fonts (gratuita). */
  google: string
  /** Respaldo si no carga. */
  fallback: string
}

export interface Direction {
  id: DirectionId
  letter: string
  name: string
  /** La idea, en una o dos frases. */
  idea: string
  display: Font
  text: Font
  /** Los títulos van en mayúsculas (A: como las inscripciones de las portadas). */
  displayUpper: boolean
  colors: {
    /** Fondo general. */
    ground: string
    /** Tarjetas y paneles. */
    surface: string
    ink: string
    muted: string
    line: string
    /** Gran campo de color (la banda de arriba). */
    field: string
    onField: string
    /** Botón principal. */
    primary: string
    onPrimary: string
    /** Acento: lo que importa (seleccionado, resaltado, "recomendado"). */
    accent: string
    /** Color de apoyo para adornos (no para textos). */
    support: string
  }
  /** Bordes: botones y tarjetas. */
  radius: { button: string; card: string }
  /** Colores del mapa en esta dirección. */
  map: MapPalette
  /** Para qué sirve cada color, en palabras (se muestra en la ficha). */
  swatches: { name: string; hex: string; use: string }[]
}

const GOOGLE = 'https://fonts.googleapis.com/css2'

export const DIRECTIONS: Direction[] = [
  {
    id: 'a',
    letter: 'A',
    name: 'Ciudad amurallada',
    idea: 'La Av. España sigue el trazo de la antigua muralla y cada entrada es una portada. Colores de adobe y piedra, letras de inscripción colonial y un borde almenado como firma.',
    display: { family: 'Cinzel', google: 'Cinzel:wght@600;700', fallback: "Georgia, 'Times New Roman', serif" },
    text: { family: 'Atkinson Hyperlegible', google: 'Atkinson+Hyperlegible:wght@400;700', fallback: "'Segoe UI', Arial, sans-serif" },
    displayUpper: true,
    colors: {
      ground: '#fbf8f3', surface: '#ffffff', ink: '#22180f', muted: '#6b5a4a', line: '#d9ccba',
      field: '#4a3426', onField: '#f6efe4', primary: '#4a3426', onPrimary: '#fbf3e6', accent: '#a8391b', support: '#d9ad5f',
    },
    radius: { button: '3px', card: '4px' },
    map: {
      background: '#efe6d8', block: '#9c3d2a', street: '#fffaf2', building: '#b55a44', buildingEdge: '#f2d9cf',
      entryText: '#3a2a1e', portal: '#4a3426', portalArch: '#f2c879', icon: '#4a3426', highlight: '#f2b134', highlightEdge: '#22180f',
      highlightFill: 'rgba(242, 177, 52, 0.3)', outsideText: '#9a8770', outsideArea: '#e6dac7', outsideStreet: '#f8f2e8', outsideMinor: '#f4ede1',
    },
    swatches: [
      { name: 'Muralla', hex: '#4a3426', use: 'Banda de arriba, botones, portadas' },
      { name: 'Piedra', hex: '#fbf8f3', use: 'Fondo' },
      { name: 'Almagre', hex: '#a8391b', use: 'Acento: lo importante' },
      { name: 'Ocre', hex: '#d9ad5f', use: 'Adornos y arcos' },
      { name: 'Manzana', hex: '#9c3d2a', use: 'Manzanas del mapa' },
    ],
  },
  {
    id: 'b',
    letter: 'B',
    name: 'Casonas',
    idea: 'Los colores de las fachadas coloniales (el amarillo del Palacio Iturregui, el azul de la Casa Urquiaga) y las rejas de fierro forjado de sus ventanas. Tarjetas con forma de ventana en arco.',
    display: { family: 'Fraunces', google: 'Fraunces:opsz,wght@9..144,700;9..144,800', fallback: "Georgia, 'Times New Roman', serif" },
    text: { family: 'Figtree', google: 'Figtree:wght@400;600;700', fallback: "'Segoe UI', Arial, sans-serif" },
    displayUpper: false,
    colors: {
      ground: '#ffffff', surface: '#ffffff', ink: '#1d1b1a', muted: '#5d5750', line: '#e2dccf',
      field: '#f0b429', onField: '#1d1b1a', primary: '#2b5d9e', onPrimary: '#ffffff', accent: '#b2442d', support: '#1d1b1a',
    },
    radius: { button: '10px', card: '28px 28px 8px 8px' },
    map: {
      background: '#f6efe0', block: '#2b5d9e', street: '#ffffff', building: '#4a78b5', buildingEdge: '#dfe9f6',
      entryText: '#1d1b1a', portal: '#f0b429', portalArch: '#1d1b1a', icon: '#1d1b1a', highlight: '#f0b429', highlightEdge: '#1d1b1a',
      highlightFill: 'rgba(240, 180, 41, 0.32)', outsideText: '#8c8272', outsideArea: '#ece2cf', outsideStreet: '#fbf7ee', outsideMinor: '#f8f2e6',
    },
    swatches: [
      { name: 'Amarillo Iturregui', hex: '#f0b429', use: 'Banda de arriba, portadas, resaltado' },
      { name: 'Azul Urquiaga', hex: '#2b5d9e', use: 'Botones y manzanas del mapa' },
      { name: 'Fierro forjado', hex: '#1d1b1a', use: 'Textos, rejas e íconos' },
      { name: 'Salmón', hex: '#b2442d', use: 'Acento: lo importante' },
      { name: 'Cal', hex: '#ffffff', use: 'Fondo' },
    ],
  },
  {
    id: 'c',
    letter: 'C',
    name: 'Chan Chan',
    idea: 'La paleta de tierra del adobe y un friso geométrico inspirado en las redes de los muros de Chan Chan, usado una sola vez por pantalla, como firma, sin recargar.',
    display: { family: 'Sora', google: 'Sora:wght@600;700', fallback: "'Segoe UI', Arial, sans-serif" },
    text: { family: 'Work Sans', google: 'Work+Sans:wght@400;500;600', fallback: "'Segoe UI', Arial, sans-serif" },
    displayUpper: false,
    colors: {
      ground: '#f3e9d8', surface: '#fbf6ee', ink: '#2a1f16', muted: '#64503c', line: '#d6c3a5',
      field: '#6e4526', onField: '#f7eedf', primary: '#2a1f16', onPrimary: '#f7eedf', accent: '#1f6b5c', support: '#c8a275',
    },
    radius: { button: '0px', card: '2px' },
    map: {
      background: '#e9dcc6', block: '#a86b3c', street: '#fbf5ea', building: '#bd8457', buildingEdge: '#f3e2cc',
      entryText: '#2a1f16', portal: '#2a1f16', portalArch: '#e3c497', icon: '#2a1f16', highlight: '#7ff0d4', highlightEdge: '#123c34',
      highlightFill: 'rgba(127, 240, 212, 0.3)', outsideText: '#8f7a60', outsideArea: '#e2d2b8', outsideStreet: '#f6eee0', outsideMinor: '#f1e7d6',
    },
    swatches: [
      { name: 'Adobe oscuro', hex: '#6e4526', use: 'Banda de arriba' },
      { name: 'Barro', hex: '#f3e9d8', use: 'Fondo' },
      { name: 'Arena', hex: '#c8a275', use: 'Friso y adornos' },
      { name: 'Huachaque', hex: '#1f6b5c', use: 'Acento: lo importante (el verde de los humedales)' },
      { name: 'Manzana', hex: '#a86b3c', use: 'Manzanas del mapa' },
    ],
  },
]

export const directionById = (id: string) => DIRECTIONS.find((d) => d.id === id)

/** Dirección de Google Fonts con las 2 tipografías de una o varias direcciones. */
export function fontsUrl(dirs: Direction[]): string {
  const families = [...new Set(dirs.flatMap((d) => [d.display.google, d.text.google]))]
  return `${GOOGLE}?${families.map((f) => `family=${f}`).join('&')}&display=swap`
}

// ── Contraste (regla WCAG) ──────────────────────────────────────
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
/** Contraste entre dos colores: 1 (iguales) a 21 (negro sobre blanco). */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}

/**
 * Parejas que tienen que leerse bien en cada dirección, con su mínimo:
 * 4,5 para textos normales; 3 para textos grandes y formas del mapa.
 */
export function contrastPairs(d: Direction): { what: string; fg: string; bg: string; min: number }[] {
  const c = d.colors
  const m = d.map
  return [
    { what: 'Texto sobre el fondo', fg: c.ink, bg: c.ground, min: 4.5 },
    { what: 'Texto secundario', fg: c.muted, bg: c.ground, min: 4.5 },
    { what: 'Texto sobre las tarjetas', fg: c.ink, bg: c.surface, min: 4.5 },
    { what: 'Texto de la banda de arriba', fg: c.onField, bg: c.field, min: 4.5 },
    { what: 'Texto del botón principal', fg: c.onPrimary, bg: c.primary, min: 4.5 },
    { what: 'Acento sobre el fondo', fg: c.accent, bg: c.ground, min: 4.5 },
    { what: 'Mapa: calles y manzanas', fg: m.street!, bg: m.block!, min: 3 },
    { what: 'Mapa: manzanas y fondo', fg: m.block!, bg: m.background!, min: 3 },
    { what: 'Mapa: nombres de las portadas', fg: m.entryText!, bg: m.background!, min: 4.5 },
    { what: 'Mapa: resaltado sobre las manzanas', fg: m.highlight!, bg: m.block!, min: 3 },
    { what: 'Mapa: arco de la portada', fg: m.portalArch!, bg: m.portal!, min: 3 },
  ]
}
