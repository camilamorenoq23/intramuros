import { describe, expect, it } from 'vitest'
import * as data from '../../data/index.ts'
import { appModel, quizCtx } from '../../logic/appModel.ts'
import { boxesOverlap, rectToBox } from '../../logic/screenBox.ts'
import { buildTour } from '../../logic/tour.ts'
import { tourMarkerRects, tourView } from '../../logic/tourView.ts'
import { layoutOverlay } from '../mapOverlay.tsx'

// Mapa del recorrido guiado (Fase 6, Paso B, punto 5): los marcadores del paseo (dónde estás y
// dónde llegas) no tapan los nombres de las calles. En el Paso A, el punto de partida cortaba
// "INDEPENDENCIA" (y "PIZARRO").

const SIZES = [
  { name: 'celular', W: 390, H: 520 },
  { name: 'compu', W: 840, H: 690 },
]
const tours = [[], ['plazuela-el-recreo'], ['catedral-de-trujillo', 'mercado-central'], ['casa-de-la-emancipacion', 'iglesia-san-agustin']]
  .map((known) => buildTour(quizCtx, known))

describe('Recorrido guiado: el mapa de cada tramo', () => {
  for (const size of SIZES) {
    it(`${size.name}: ningún nombre de calle queda debajo de los marcadores del paseo`, () => {
      let checked = 0
      for (const tour of tours) tour.legs.forEach((leg, li) => leg.runs.forEach((_, ri) => {
        const view = tourView(appModel, tour, li, ri, size.W, size.H)
        const markers = tourMarkerRects(view, tour, li, ri)
        const layout = layoutOverlay(appModel, view, {
          streets: data.streets, reserved: markers, free: { x: 0, y: 0, width: size.W, height: size.H },
          names: true, arrows: true, places: true, ghost: false, revealed: new Set(),
        })
        for (const m of markers) for (const n of layout.nameBoxes) {
          expect(boxesOverlap(rectToBox(m), n.box), `${leg.from}→${leg.to}, calle ${ri + 1}: ${n.streetId}`).toBe(false)
          checked++
        }
      }))
      expect(checked).toBeGreaterThan(100)
    })
  }
})
