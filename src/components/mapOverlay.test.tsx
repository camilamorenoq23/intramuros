import { describe, expect, it } from 'vitest'
import { isValidElement, type ReactElement, type ReactNode } from 'react'
import * as data from '../data/index.ts'
import { buildCityMap, pointInPolygon, type Pt } from '../logic/cityMap.ts'
import { fitView, toScreen, type Padding } from '../logic/mapView.ts'
import { perspectiveRotation, type PerspectiveId } from '../logic/perspective.ts'
import { boxesOverlap, layoutOverlay, type Box, type ScreenRect } from './mapOverlay.tsx'
import { quizMapView, quizReserved } from '../logic/quizMap.ts'

// Pruebas de la capa de nombres: las 8 entradas tienen que verse siempre
// (con su nombre sobre el mapa o como etiqueta en el borde), sin tapar los botones,
// el panel ni otras etiquetas. Se usan las mismas medidas que la pantalla Explorar.

const model = buildCityMap({ ...data, areas: data.mapAreas })
const CARD_WIDTH = 320

/** Lo que dibuja la capa, aplanado (para buscar los nombres de las entradas). */
function elements(node: ReactNode, out: ReactElement[] = []): ReactElement[] {
  if (Array.isArray(node)) node.forEach((n) => elements(n, out))
  else if (isValidElement(node)) {
    out.push(node)
    elements((node.props as { children?: ReactNode }).children, out)
  }
  return out
}

interface Screen {
  name: string
  W: number
  H: number
  wide: boolean
  /** Alto del panel de abajo (celular). */
  sheet: number
}

const SCREENS: Screen[] = [
  { name: 'celular 390, panel cerrado', W: 390, H: 790, wide: false, sheet: 58 },
  { name: 'celular 390, panel a la mitad', W: 390, H: 790, wide: false, sheet: Math.round(0.44 * 790) },
  { name: 'celular chico 360', W: 360, H: 590, wide: false, sheet: 58 },
  { name: 'compu 1280', W: 1280, H: 750, wide: true, sheet: 0 },
]

function layoutFor(screen: Screen, perspective: PerspectiveId) {
  const { W, H, wide, sheet } = screen
  const padding: Padding = wide
    ? { top: 64, right: 70, bottom: 16, left: CARD_WIDTH + 28 }
    : { top: 60, right: 30, bottom: Math.min(sheet, Math.round(0.44 * H)) + 30, left: 30 }
  const rot = perspectiveRotation(perspective, model)
  const entry = model.entries.find((e) => `entry:${e.id}` === perspective)
  const view = fitView([...(wide ? model.extent : model.ovalExtent), ...(entry ? [entry.to] : [])], rot, W, H, padding)
  const free: ScreenRect = wide
    ? { x: CARD_WIDTH + 24, y: 0, width: W - CARD_WIDTH - 24, height: H }
    : { x: 0, y: 0, width: W, height: H - sheet }
  const reserved: ScreenRect[] = [
    { x: 0, y: 0, width: 230, height: 54 },
    { x: W - 60, y: 0, width: 60, height: 60 },
    { x: W - 56, y: 60, width: 56, height: 160 },
    ...(wide
      ? [{ x: 0, y: 0, width: CARD_WIDTH + 20, height: H }, { x: W - 300, y: H - 84, width: 300, height: 84 }]
      : [{ x: 0, y: H - sheet, width: W, height: sheet }, { x: W - 200, y: H - sheet - 22, width: 200, height: 22 }]),
  ]
  const layout = layoutOverlay(model, view, {
    streets: data.streets, reserved, free, names: true, arrows: true, places: true, ghost: false, revealed: new Set(),
  })
  return { layout, reserved }
}

const PERSPECTIVES: PerspectiveId[] = ['north', ...data.entries.map((e) => `entry:${e.id}` as PerspectiveId)]

/** Rectángulo aproximado de una etiqueta del borde (igual que en mapOverlay). */
const chipRect = (c: { name: string; vertical: boolean; x: number; y: number }) => {
  const along = c.name.length * 3.2 + 16
  const [hw, hh] = c.vertical ? [12, along] : [along, 12]
  return { x0: c.x - hw, x1: c.x + hw, y0: c.y - hh, y1: c.y + hh }
}
const overlaps = (a: { x0: number; x1: number; y0: number; y1: number }, b: { x0: number; x1: number; y0: number; y1: number }) =>
  a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1

describe('Las 8 entradas siempre se ven', () => {
  for (const screen of SCREENS) {
    it(`${screen.name}: en todas las perspectivas`, () => {
      for (const perspective of PERSPECTIVES) {
        const { layout, reserved } = layoutFor(screen, perspective)
        const named = elements(layout.content)
          .map((e) => String(e.key ?? ''))
          .filter((k) => k.startsWith('entrada-nombre-'))
          .map((k) => k.replace('entrada-nombre-', ''))
        const chips = layout.edgeChips.map((c) => c.entryId)
        expect([...named, ...chips].sort(), `${perspective}: faltan ${data.entries.map((e) => e.id).filter((id) => ![...named, ...chips].includes(id)).join(', ')} · etiquetas: ${layout.edgeChips.map((c) => `${c.entryId}@${c.x.toFixed(0)},${c.y.toFixed(0)}${c.vertical ? 'v' : 'h'}`).join(' ')}`).toEqual(data.entries.map((e) => e.id).sort())

        // Las etiquetas del borde no tapan botones, panel ni otras etiquetas.
        const rects = layout.edgeChips.map(chipRect)
        rects.forEach((r, i) => {
          for (const q of reserved) {
            expect(overlaps(r, { x0: q.x, x1: q.x + q.width, y0: q.y, y1: q.y + q.height }), `${perspective} ${layout.edgeChips[i].entryId} tapa un botón`).toBe(false)
          }
          rects.slice(i + 1).forEach((q) => expect(overlaps(r, q), `${perspective}: etiquetas encimadas`).toBe(false))
        })
      }
    })
  }
})

// ── Mapa de las preguntas: el óvalo llena casi todo el espacio ─────
// (En el celular, el mapa de la pregunta mide unos 390 × 330 px; en la compu, 880 × 750.)
const QUIZ_SCREENS = [
  { name: 'pregunta en celular', W: 390, H: 330 },
  { name: 'pregunta en celular alto', W: 390, H: 430 },
  { name: 'pregunta en la compu', W: 880, H: 750 },
]

describe('Nombres de las entradas: nunca sobre el óvalo ni encimados', () => {
  const oval = (view: Parameters<typeof toScreen>[0]) => model.ovalExtent.map((p) => toScreen(view, p))
  const corners = (b: Box): Pt[] => {
    const [c, s] = [Math.cos(b.angle), Math.sin(b.angle)]
    return [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]].map(([fx, fy]) => ({ x: b.cx + fx * b.hw * c - fy * b.hh * s, y: b.cy + fx * b.hw * s + fy * b.hh * c }))
  }
  const check = (name: string, view: Parameters<typeof toScreen>[0], layout: ReturnType<typeof layoutOverlay>, all8: boolean) => {
    const poly = oval(view)
    const chipBoxes: Box[] = layout.edgeChips.map((c) => {
      const r = chipRect(c)
      return { cx: (r.x0 + r.x1) / 2, cy: (r.y0 + r.y1) / 2, hw: (r.x1 - r.x0) / 2 - 2, hh: (r.y1 - r.y0) / 2 - 2, angle: 0 }
    })
    const boxes = [...layout.entryBoxes.map((e) => ({ id: e.entryId, box: e.box })), ...layout.edgeChips.map((c, i) => ({ id: c.entryId, box: chipBoxes[i] }))]
    for (const { id, box } of boxes) {
      expect(corners(box).some((p) => pointInPolygon(p, poly)), `${name}: ${id} queda sobre el óvalo`).toBe(false)
    }
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => expect(boxesOverlap(a.box, b.box), `${name}: ${a.id} y ${b.id} se enciman`).toBe(false)))
    if (all8) expect(boxes.map((b) => b.id).sort(), `${name}: faltan entradas · ${boxes.map((b) => `${b.id}@${b.box.cx.toFixed(0)},${b.box.cy.toFixed(0)}`).join(' ')}`).toEqual(data.entries.map((e) => e.id).sort())
  }

  for (const screen of SCREENS) {
    it(`Explorar · ${screen.name}`, () => {
      for (const perspective of PERSPECTIVES) {
        const { layout } = layoutFor(screen, perspective)
        const { W, H, wide, sheet } = screen
        const padding: Padding = wide
          ? { top: 64, right: 70, bottom: 16, left: CARD_WIDTH + 28 }
          : { top: 60, right: 30, bottom: Math.min(sheet, Math.round(0.44 * H)) + 30, left: 30 }
        const entry = model.entries.find((e) => `entry:${e.id}` === perspective)
        const view = fitView([...(wide ? model.extent : model.ovalExtent), ...(entry ? [entry.to] : [])], perspectiveRotation(perspective, model), W, H, padding)
        check(`${screen.name} · ${perspective}`, view, layout, false)
      }
    })
  }

  for (const screen of QUIZ_SCREENS) {
    it(`${screen.name}: las 8 se ven, fuera del óvalo y sin encimarse`, () => {
      for (const perspective of PERSPECTIVES.filter((p) => p !== 'north')) {
        const view = quizMapView(model, perspectiveRotation(perspective, model), screen.W, screen.H)
        const free: ScreenRect = { x: 0, y: 0, width: screen.W, height: screen.H }
        const layout = layoutOverlay(model, view, {
          streets: data.streets, reserved: quizReserved(screen.W, screen.H), free, names: false, arrows: true, places: true, ghost: false, revealed: new Set(),
        })
        check(`${screen.name} · ${perspective}`, view, layout, true)
      }
    })
  }
})
