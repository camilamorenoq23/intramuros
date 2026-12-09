// Identidad visual oficial de Intramuros (Fase 4, Paso 1): la dirección A, "Ciudad amurallada".
// La Av. España sigue el trazo de la antigua muralla y cada entrada es una portada.
// Colores de adobe y piedra, letras de inscripción colonial (Cinzel) para el logotipo y los
// títulos grandes, y una letra muy legible (Atkinson Hyperlegible) para todo lo demás.
//
// Los colores están en DOS lugares que deben coincidir (una prueba lo revisa):
// - aquí, para las cuentas de contraste y para el mapa;
// - en src/index.css (@theme), para las clases de Tailwind (bg-wall, text-ink…).
// Las propuestas B "Casonas" y C "Chan Chan" quedaron en el historial de Git (commit 0d05780).

export const THEME_COLORS = {
  /** Fondo general (piedra clara). */
  ground: '#fbf8f3',
  /** Tarjetas y paneles. */
  surface: '#ffffff',
  /** Fondos suaves (cajitas dentro de un panel). */
  sand: '#f3ece1',
  /** Bordes. */
  line: '#d9ccba',
  lineSoft: '#ebe3d6',
  lineStrong: '#c4b39c',
  /** Textos. */
  ink: '#22180f',
  inkSoft: '#43352a',
  muted: '#6b5a4a',
  /** Solo adornos (no para textos que haya que leer). */
  faint: '#a89884',
  /** Muralla: la banda de arriba, los botones principales y las portadas. */
  wall: '#4a3426',
  wallHover: '#5e4434',
  onWall: '#f6efe4',
  /** Almagre (rojo de tierra): lo que importa (seleccionado, recomendado, avance). */
  almagre: '#a8391b',
  almagreSoft: '#f6e4dc',
  /** Ocre: adornos, arcos y el borde de los botones. */
  ochre: '#d9ad5f',
  ochreSoft: '#f8eedb',
} as const

export type ThemeColor = keyof typeof THEME_COLORS

/** Nombre de cada color en las clases de Tailwind (ground → "ground", lineSoft → "line-soft"). */
export const cssName = (key: string) => key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)

export const THEME_FONTS = {
  /** Logotipo y títulos grandes (en mayúsculas, como las inscripciones de las portadas). */
  display: { family: 'Cinzel', fallback: "Georgia, 'Times New Roman', serif" },
  /** Todo lo demás: textos, botones, preguntas y el mapa. */
  text: { family: 'Atkinson Hyperlegible', fallback: "'Segoe UI', Roboto, Arial, sans-serif" },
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

/** Colores del mapa que entran en la revisión de contraste. */
export interface MapColors {
  background: string
  block: string
  street: string
  entryText: string
  accessText: string
  highlight: string
  portal: string
  portalArch: string
  portalIn: string
  portalOut: string
  icon: string
  pedestrian: string
  walkText: string
  referenceText: string
  wallRemain: string
}

/**
 * Parejas que tienen que leerse bien, con su mínimo:
 * 4,5 para textos normales; 3 para textos grandes y formas del mapa.
 */
export function contrastPairs(map: MapColors): { what: string; fg: string; bg: string; min: number }[] {
  const c = THEME_COLORS
  return [
    { what: 'Texto sobre el fondo', fg: c.ink, bg: c.ground, min: 4.5 },
    { what: 'Texto secundario sobre el fondo', fg: c.muted, bg: c.ground, min: 4.5 },
    { what: 'Texto secundario sobre las tarjetas', fg: c.muted, bg: c.surface, min: 4.5 },
    { what: 'Texto secundario sobre las cajitas', fg: c.muted, bg: c.sand, min: 4.5 },
    { what: 'Texto sobre las tarjetas', fg: c.ink, bg: c.surface, min: 4.5 },
    { what: 'Texto de la banda de arriba', fg: c.onWall, bg: c.wall, min: 4.5 },
    { what: 'Texto del botón principal', fg: c.onWall, bg: c.wall, min: 4.5 },
    { what: 'Texto del botón al pasar el mouse', fg: c.onWall, bg: c.wallHover, min: 4.5 },
    { what: 'Acento (almagre) sobre el fondo', fg: c.almagre, bg: c.ground, min: 4.5 },
    { what: 'Acento (almagre) sobre su fondo suave', fg: c.almagre, bg: c.almagreSoft, min: 4.5 },
    { what: 'Texto sobre el acento', fg: '#ffffff', bg: c.almagre, min: 4.5 },
    { what: 'Texto sobre el ocre ("Empieza aquí")', fg: c.ink, bg: c.ochre, min: 4.5 },
    { what: 'Mapa: calles y manzanas', fg: map.street, bg: map.block, min: 3 },
    { what: 'Mapa: manzanas y fondo', fg: map.block, bg: map.background, min: 3 },
    { what: 'Mapa: nombres de las portadas', fg: map.entryText, bg: map.background, min: 4.5 },
    { what: 'Mapa: nombres de los accesos a la Av. España', fg: map.accessText, bg: map.background, min: 4.5 },
    { what: 'Mapa: resaltado sobre las manzanas', fg: map.highlight, bg: map.block, min: 3 },
    { what: 'Mapa: arco de la portada', fg: map.portalArch, bg: map.portal, min: 3 },
    { what: 'Mapa: portada sobre el fondo', fg: map.portal, bg: map.background, min: 3 },
    { what: 'Mapa: flecha blanca de una ENTRADA', fg: '#ffffff', bg: map.portalIn, min: 3 },
    { what: 'Mapa: señal de ENTRADA sobre el fondo', fg: map.portalIn, bg: map.background, min: 3 },
    { what: 'Mapa: flecha blanca de una SALIDA', fg: '#ffffff', bg: map.portalOut, min: 3 },
    { what: 'Mapa: señal de SALIDA sobre el fondo', fg: map.portalOut, bg: map.background, min: 3 },
    { what: 'Mapa: íconos sobre su círculo blanco', fg: map.icon, bg: '#ffffff', min: 4.5 },
    { what: 'Mapa: adoquines del Pizarro y manzanas', fg: map.pedestrian, bg: map.block, min: 3 },
    { what: 'Mapa: nombre del Paseo Peatonal Pizarro sobre los adoquines', fg: map.walkText, bg: map.pedestrian, min: 4.5 },
    { what: 'Mapa: nombres de los puntos de referencia (con su borde de calle)', fg: map.referenceText, bg: map.street, min: 4.5 },
    { what: 'Mapa: marca de baluarte sobre la Av. España', fg: map.wallRemain, bg: map.street, min: 3 },
  ]
}
