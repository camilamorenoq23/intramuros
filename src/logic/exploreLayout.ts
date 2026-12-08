import type { CityMapModel } from './cityMap.ts'
import type { MapView, Padding } from './mapView.ts'
import type { PerspectiveId } from './perspective.ts'
import { fitWithPortals } from './portals.ts'
import type { ScreenRect } from './screenBox.ts'

// Cuentas de la pantalla Explorar (funciones puras: reciben el tamaño y devuelven números).
// Están aquí, y no en la pantalla, para que las pruebas usen EXACTAMENTE las mismas medidas.

export const PEEK = 58 // alto del panel asomado (celular)
export const CARD_WIDTH = 320 // ancho de la tarjeta (compu)

/** Alturas del panel del celular: asomado, a media altura y abierto. */
export const sheetSnaps = (H: number) => [PEEK, Math.round(H * 0.44), Math.round(H * 0.78)]

/** Márgenes para encuadrar: lo tapado por el panel y la fila de arriba. */
export function paddingFor(wide: boolean, H: number, sheetIndex: number): Padding {
  return wide
    ? { top: 64, right: 70, bottom: 16, left: CARD_WIDTH + 28 }
    : { top: 60, right: 12, bottom: sheetSnaps(H)[Math.min(sheetIndex, 1)] + 12, left: 12 }
}

/** Parte de la pantalla que no tapa el panel ni la tarjeta. */
export function freeFor(wide: boolean, W: number, H: number, sheetHeight: number): ScreenRect {
  return wide ? { x: CARD_WIDTH + 24, y: 0, width: W - CARD_WIDTH - 24, height: H } : { x: 0, y: 0, width: W, height: H - sheetHeight }
}

/** Zonas donde no puede ir ningún nombre: botones, panel, tarjeta y crédito. */
export function reservedFor(wide: boolean, W: number, H: number, sheetHeight: number, ghost = false): ScreenRect[] {
  const r: ScreenRect[] = [
    { x: 0, y: 0, width: 230, height: 54 }, // botón de perspectiva
    { x: W - 60, y: 0, width: 60, height: 60 }, // brújula
    { x: W - 56, y: 60, width: 56, height: 160 }, // botones de la derecha
  ]
  if (ghost) r.push({ x: W / 2 - 150, y: 54, width: 300, height: 44 })
  if (wide) {
    r.push({ x: 0, y: 0, width: CARD_WIDTH + 20, height: H }) // tarjeta
    r.push({ x: W - 300, y: H - 84, width: 300, height: 84 }) // giro y crédito
  } else {
    r.push({ x: 0, y: H - sheetHeight, width: W, height: sheetHeight }) // panel
    r.push({ x: W - 200, y: H - sheetHeight - 22, width: 200, height: 22 }) // crédito
  }
  return r
}

/**
 * Todo el óvalo con sus 8 portadas y sus nombres. Si se entra por una avenida,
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
): MapView {
  const entry = perspective?.startsWith('entry:') ? [...model.entries, ...model.accesses].find((e) => `entry:${e.id}` === perspective) : undefined
  const sheetHeight = wide ? 0 : sheetSnaps(H)[Math.min(sheetIndex, 1)]
  return fitWithPortals(model, rotationDeg, W, H, paddingFor(wide, H, sheetIndex), reservedFor(wide, W, H, sheetHeight), entry ? [entry.to] : [])
}
