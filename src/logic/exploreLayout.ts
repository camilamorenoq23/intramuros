import type { CityMapModel } from './cityMap.ts'
import type { MapView, Padding } from './mapView.ts'
import type { PerspectiveId } from './perspective.ts'
import { fitWithPortals } from './portals.ts'
import type { ScreenRect } from './screenBox.ts'

// Cuentas de la pantalla Explorar (funciones puras: reciben el tamaño y devuelven números).
// Están aquí, y no en la pantalla, para que las pruebas usen EXACTAMENTE las mismas medidas.

export const PEEK = 58 // alto del panel asomado (celular)
export const CARD_WIDTH = 320 // ancho de la tarjeta (compu)
export const TAB_WIDTH = 40 // ancho de la tarjeta plegada en una pestaña (compu)
export const TIP_WIDTH = 300 // ancho del consejo de la perspectiva

/**
 * Lo que flota sobre el mapa y cambia las cuentas: la tarjeta plegada (compu)
 * y el consejo junto al botón de perspectiva.
 */
export interface ExploreChrome {
  /** En la compu, la tarjeta está plegada en una pestaña. */
  collapsed?: boolean
  /** Se ve el consejo de la perspectiva. */
  tip?: boolean
  /** Modo fantasma (con su aviso arriba). */
  ghost?: boolean
}

/** Ancho que ocupa la tarjeta de la compu (abierta o plegada). */
export const cardSpace = (collapsed = false) => (collapsed ? TAB_WIDTH : CARD_WIDTH)

/** Dónde empieza (x) el botón de perspectiva. */
export const perspectiveLeft = (wide: boolean, collapsed = false) => (wide ? cardSpace(collapsed) + 28 : 8)

/** Caja del consejo de la perspectiva (debajo del botón). */
export function tipBox(wide: boolean, W: number, collapsed = false): ScreenRect {
  const x = perspectiveLeft(wide, collapsed)
  const width = Math.min(TIP_WIDTH, W - x - 64) // sin tapar los botones de la derecha
  return { x, y: 60, width, height: width < 280 ? 112 : 92 }
}

/** Alturas del panel del celular: asomado, a media altura y abierto. */
export const sheetSnaps = (H: number) => [PEEK, Math.round(H * 0.44), Math.round(H * 0.78)]

/** Márgenes para encuadrar: lo tapado por el panel y la fila de arriba. */
export function paddingFor(wide: boolean, H: number, sheetIndex: number, collapsed = false): Padding {
  return wide
    ? { top: 64, right: 70, bottom: 16, left: cardSpace(collapsed) + 28 }
    : { top: 60, right: 12, bottom: sheetSnaps(H)[Math.min(sheetIndex, 1)] + 12, left: 12 }
}

/** Parte de la pantalla que no tapa el panel ni la tarjeta. */
export function freeFor(wide: boolean, W: number, H: number, sheetHeight: number, collapsed = false): ScreenRect {
  const left = cardSpace(collapsed) + 24
  return wide ? { x: left, y: 0, width: W - left, height: H } : { x: 0, y: 0, width: W, height: H - sheetHeight }
}

/** Zonas donde no puede ir ningún nombre: botones, panel, tarjeta, consejo y crédito. */
export function reservedFor(wide: boolean, W: number, H: number, sheetHeight: number, chrome: ExploreChrome = {}): ScreenRect[] {
  const { collapsed = false, tip = false, ghost = false } = chrome
  const r: ScreenRect[] = [
    { x: perspectiveLeft(wide, collapsed) - 8, y: 0, width: 238, height: 54 }, // botón de perspectiva
    { x: W - 60, y: 0, width: 60, height: 60 }, // brújula
    { x: W - 56, y: 60, width: 56, height: 160 }, // botones de la derecha
  ]
  if (ghost) r.push({ x: W / 2 - 150, y: 54, width: 300, height: 44 })
  if (tip) r.push(tipBox(wide, W, collapsed))
  if (wide) {
    r.push({ x: 0, y: 0, width: cardSpace(collapsed) + 20, height: H }) // tarjeta (o pestaña)
    r.push({ x: W - 300, y: H - 84, width: 300, height: 84 }) // giro y crédito
  } else {
    r.push({ x: 0, y: H - sheetHeight, width: W, height: sheetHeight }) // panel
    r.push({ x: W - 200, y: H - sheetHeight - 22, width: 200, height: 22 }) // crédito
  }
  return r
}

/**
 * Todo el óvalo con sus portadas y sus nombres. Si se entra por una avenida,
 * también su tramo de afuera, para que se vea por dónde llegas.
 */
export function overviewView(
  model: CityMapModel,
  wide: boolean,
  W: number,
  H: number,
  rotationDeg: number,
  sheetIndex: number,
  perspective?: PerspectiveId,
  chrome: ExploreChrome = {},
): MapView {
  const entry = perspective?.startsWith('entry:') ? [...model.entries, ...model.accesses].find((e) => `entry:${e.id}` === perspective) : undefined
  const sheetHeight = wide ? 0 : sheetSnaps(H)[Math.min(sheetIndex, 1)]
  const pad = paddingFor(wide, H, sheetIndex, chrome.collapsed)
  return fitWithPortals(model, rotationDeg, W, H, pad, reservedFor(wide, W, H, sheetHeight, chrome), entry ? [entry.to] : [])
}
