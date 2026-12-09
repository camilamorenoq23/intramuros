import { describe, expect, it } from 'vitest'
import * as data from '../data/index.ts'
import { CATEGORY_LABELS } from '../components/categories.ts'
import type { LandmarkCategory } from '../data/types.ts'
import { ALL_PLACES_SCALE, buildCityMap, dist, landmarkVisible, type Pt } from './cityMap.ts'
import { andBefore, blockSentence } from './describe.ts'
import { cornerInfo, cornerName, landmarkInfo, orderedSegments, streetInfo } from './explore.ts'
import { pickTarget } from './hitTest.ts'
import {
  angleDelta, focusView, fromScreen, rotateAt, screenMatrix, toScreen, worldMatrix, zoomAt, type MapView,
} from './mapView.ts'
import { entryOrientation, entryRotation, parsePerspective, perspectiveRotation, rotationText, screenSide, sideOf } from './perspective.ts'
import { buildSearchIndex, normalize, search } from './search.ts'

// Pruebas de la lógica de "Explorar" (Fase 2, Pasos C y D).

const model = buildCityMap({ ...data, areas: data.mapAreas })
const crossingNames = (streetId: string) => streetInfo(streetId, data, model)!.crossings.map((c) => c.name)

describe('Orden de los cruces', () => {
  it('Bolívar: de la Av. España (Av. Perú) a la Av. España, en el sentido del tránsito', () => {
    expect(crossingNames('bolivar')).toEqual([
      'Av. España', 'Estete', 'Colón', 'Junín', 'Gamarra', 'Orbegoso', 'D. de Almagro', 'Bolognesi', 'A. Ugarte', 'Av. España',
    ])
    expect(streetInfo('bolivar', data, model)!.crossings[0].entryName).toBe('Av. Perú')
  })

  it('Pizarro: con autos hasta Orbegoso y peatonal desde ahí', () => {
    const info = streetInfo('pizarro', data, model)!
    expect(info.crossings.map((c) => c.name)).toEqual([
      'Av. España', 'A. Ugarte', 'Bolognesi', 'D. de Almagro', 'Orbegoso', 'Gamarra', 'Junín', 'Colón', 'Estete', 'Av. España',
    ])
    expect(info.crossings.map((c) => c.nextFlow)).toEqual([
      'oneway', 'oneway', 'oneway', 'oneway', 'pedestrian', 'pedestrian', 'pedestrian', 'pedestrian', 'pedestrian', undefined,
    ])
  })

  it('marca las cuadras de doble sentido (Gamarra al empezar, Junín al terminar)', () => {
    expect(streetInfo('gamarra', data, model)!.crossings[0].nextFlow).toBe('twoway')
    const junin = streetInfo('junin', data, model)!.crossings
    expect(junin.at(-2)!.nextFlow).toBe('twoway')
    expect(junin.filter((c) => c.nextFlow === 'twoway')).toHaveLength(1)
  })

  it('en cada calle, dos cruces seguidos están unidos por una cuadra', () => {
    for (const s of data.streets) {
      const legs = orderedSegments(s.id, data.segments)
      expect(legs).toHaveLength(data.segments.filter((x) => x.streetId === s.id).length)
      for (let i = 1; i < legs.length; i++) expect(legs[i].from).toBe(legs[i - 1].to)
    }
  })

  it('la Av. España es un anillo con 27 cruces', () => {
    expect(crossingNames('av-espana')).toHaveLength(27)
  })

  it('los lugares de una calle están en el orden del recorrido', () => {
    const names = streetInfo('pizarro', data, model)!.landmarks.map((l) => l.name)
    expect(names.indexOf('Plaza de Armas')).toBeLessThan(names.indexOf('Catedral de Trujillo'))
    expect(names.at(-1)).toBe('Plazuela El Recreo')
  })
})

describe('Esquinas y lugares', () => {
  it('nombra la esquina con la vertical primero: "Pizarro × Junín"', () => {
    expect(cornerName('junin-pizarro', data)).toBe('Pizarro × Junín')
    expect(cornerName('espana-bolivar-abajo', data)).toBe('Bolívar × Av. España')
  })

  it('una esquina muestra los lugares de las manzanas que la rodean', () => {
    const info = cornerInfo('junin-pizarro', data, model)!
    expect(info.landmarks.length).toBeGreaterThan(0)
    for (const l of info.landmarks) {
      expect(data.landmarks.find((x) => x.id === l.id)!.streets).toEqual(expect.arrayContaining(['junin', 'pizarro']))
    }
  })

  it('la Catedral: sus 4 calles y una esquina de su manzana', () => {
    const info = landmarkInfo('catedral-de-trujillo', data, model)!
    expect(info.streets.map((s) => s.name)).toEqual(['Orbegoso', 'Gamarra', 'Pizarro', 'Independencia'])
    expect(['orbegoso-pizarro', 'orbegoso-independencia', 'gamarra-pizarro', 'gamarra-independencia']).toContain(info.nearestCorner!.id)
    expect(info.blockText).toBe('Entre Orbegoso y Gamarra, y entre Pizarro e Independencia.')
  })
})

describe('La manzana en una frase', () => {
  const sentence = (id: string) => blockSentence(data.landmarks.find((l) => l.id === id)!.streets, data.streets)

  it('Plaza de Armas: "y" entre calles, "e" antes de Independencia', () => {
    expect(sentence('plaza-de-armas')).toBe('Entre D. de Almagro y Orbegoso, y entre Pizarro e Independencia.')
  })

  it('la avenida lleva artículo: "la Av. España"', () => {
    expect(sentence('colegio-raimondi')).toBe('Entre Gamarra y Junín, y entre Zepita y la Av. España.')
  })

  it('manzana de tres calles: "Sobre X, entre A y B"', () => {
    expect(sentence('plazuela-el-recreo')).toBe('Sobre Estete, entre Pizarro y la Av. España.')
  })

  it('"e" solo cuando la palabra suena "i"', () => {
    expect(andBefore('Independencia')).toBe('e')
    expect(andBefore('Hidalgo')).toBe('e')
    expect(andBefore('Hierro')).toBe('y')
    expect(andBefore('Pizarro')).toBe('y')
  })

  it('todos los lugares tienen su frase', () => {
    for (const l of data.landmarks) expect(sentence(l.id), l.id).toMatch(/^(Entre|Sobre|En la esquina) .+\.$/)
  })
})

describe('Izquierda y derecha', () => {
  it('mirando hacia arriba de la pantalla, el este (x+) queda a la derecha', () => {
    expect(sideOf({ x: 0, y: 0 }, { x: 0, y: -1 }, { x: 5, y: 0 })).toBe('right')
    expect(sideOf({ x: 0, y: 0 }, { x: 0, y: -1 }, { x: -5, y: 0 })).toBe('left')
  })

  it('en pantalla, la izquierda y la derecha dependen del giro', () => {
    const [o, east] = [{ x: 0, y: 0 }, { x: 10, y: 0 }]
    expect(screenSide(0, o, east)).toBe('right') // norte arriba: el este a la derecha
    expect(screenSide(180, o, east)).toBe('left') // sur arriba: el este a la izquierda
  })

  it('entrando por la Av. Perú: Ayacucho a la izquierda y Pizarro a la derecha', () => {
    const o = entryOrientation('av-peru', data, model)!
    expect(o.streetName).toBe('Bolívar')
    expect(o.leftStreet).toBe('Ayacucho')
    expect(o.rightStreet).toBe('Pizarro')
    expect(o.firstCross).toBe('Estete')
    expect(o.sentences[0]).toBe('Entraste por Av. Perú: sigues por Bolívar.')
  })

  // Prueba independiente: la imagen de referencia también dice qué es izquierda y derecha.
  // Si entras por abajo de la imagen caminas hacia arriba; por la izquierda, hacia la derecha; etc.
  const imageHeading: Record<string, Pt> = { bottom: { x: 0, y: -1 }, top: { x: 0, y: 1 }, left: { x: 1, y: 0 }, right: { x: -1, y: 0 } }

  it('para cada entrada, la izquierda y la derecha coinciden con la imagen', () => {
    for (const e of data.entries) {
      const o = entryOrientation(e.id, data, model)!
      const corner = data.intersections.find((c) => c.id === e.intersectionId)!
      const heading = imageHeading[e.side]
      const imageSideOf = (streetName: string) => {
        const street = data.streets.find((s) => s.name === streetName)!
        const pts = data.intersections.filter((c) => c.streets.includes(street.id) && !c.streets.includes('av-espana'))
        const near = pts.reduce((m, p) => (dist(p, corner) < dist(m, corner) ? p : m))
        return sideOf(corner, heading, near)
      }
      if (o.leftStreet) expect(imageSideOf(o.leftStreet), `${e.name}: ${o.leftStreet}`).toBe('left')
      if (o.rightStreet) expect(imageSideOf(o.rightStreet), `${e.name}: ${o.rightStreet}`).toBe('right')
      // Para los lugares se mide contra la cuadra de la calle que está a su altura (no contra
      // la esquina de entrada): las calles de la imagen se inclinan un poco a lo largo del óvalo.
      const own = data.intersections
        .filter((c) => c.streets.includes(e.continuationOf!))
        .sort((p, q) => dist(p, corner) - dist(q, corner))
      const landmarkSide = (name: string) => {
        const l = data.landmarks.find((x) => x.name === name)!
        let best = { d: Infinity, side: sideOf(corner, heading, l) }
        for (let i = 0; i + 1 < own.length; i++) {
          const [p, q] = [own[i], own[i + 1]]
          const mid = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }
          const d = dist(mid, l)
          if (d < best.d) best = { d, side: sideOf(p, { x: q.x - p.x, y: q.y - p.y }, l) }
        }
        return best.side
      }
      if (o.leftLandmark) expect(landmarkSide(o.leftLandmark), `${e.name}: ${o.leftLandmark}`).toBe('left')
      if (o.rightLandmark) expect(landmarkSide(o.rightLandmark), `${e.name}: ${o.rightLandmark}`).toBe('right')
    }
  })

  it('el giro se describe sin "arriba" ni "derecha"', () => {
    expect(rotationText(0, model, data.entries)).toBe('Norte arriba')
    const ejercito = perspectiveRotation('entry:av-el-ejercito', model)
    expect(rotationText(ejercito, model, data.entries)).toBe('Como si entraras por Av. El Ejército')
    expect(rotationText(ejercito + 60, model, data.entries)).toBe('Giro libre')
  })

  it('los lugares de referencia al entrar no se repiten entre entradas (salvo si ya no queda otro)', () => {
    const seen = new Map<string, string>()
    const repeated: string[] = []
    for (const e of data.entries) {
      const o = entryOrientation(e.id, data, model)!
      for (const name of [o.leftLandmark, o.rightLandmark]) {
        if (!name) continue
        if (seen.has(name)) repeated.push(`${e.id}: ${name}`)
        seen.set(name, e.id)
      }
    }
    // Calle Agricultura (a Colón): todos los lugares de la manzana Junín–Colón de su derecha ya
    // los usan otras portadas; se nombra el más cercano a la entrada.
    expect(repeated).toEqual(['calle-agricultura: Museo de Juguete'])
  })

  it('dice si se puede seguir de frente en auto', () => {
    const drive = Object.fromEntries(data.entries.map((e) => [e.id, entryOrientation(e.id, data, model)!.canDrive]))
    expect(drive).toEqual({
      'av-larco': 'partial', // Pizarro baja desde la Av. Larco, pero desde Orbegoso es peatonal
      'av-mansiche': 'no', // Orbegoso termina en la Av. Mansiche
      'av-vera-enriquez': 'partial', // solo la última cuadra de Junín es de doble sentido
      'av-miraflores': 'no', // San Martín baja hacia la Av. Miraflores
      'av-el-ejercito': 'yes', // Independencia sube desde la Av. El Ejército
      'av-peru': 'yes', // Bolívar sube desde la Av. Perú
      'jr-union': 'no', // Ayacucho baja hacia el Jr. Unión
      'jr-atahualpa': 'no', // Gamarra va hacia el lado de Moche: termina en el Jr. Atahualpa
      'jr-francisco-de-zela': 'yes', // Junín va hacia el lado de Mansiche desde el Jr. Francisco de Zela
      'av-pedro-muniz': 'no', // Bolognesi va hacia el lado de Mansiche: termina en la Av. Pedro Muñiz
      // Portadas confirmadas por Camila en el terreno (Ajustes 2, Paso 1).
      'calle-tupac-yupanqui': 'no', // D. de Almagro termina en la Calle Túpac Yupanqui
      'calle-huayna-capac': 'yes', // Orbegoso va hacia el lado de Mansiche desde la Calle Huayna Cápac
      'calle-salaverry': 'yes', // D. de Almagro va hacia el lado de Moche desde la Calle Salaverry
      'calle-agricultura': 'yes', // Colón va hacia el lado de Moche desde la Calle Agricultura
    })
  })

  it('en una salida, el panel dice que por ahí salen los autos y que a pie sí se entra', () => {
    const o = entryOrientation('jr-atahualpa', data, model)!
    expect(o.type).toBe('salida')
    expect(o.sentences[0]).toBe('Por aquí salen los autos de Gamarra. En auto no puedes entrar; a pie, sí.')
    expect(o.sentences[1]).toBe('Si entras a pie, sigues por Gamarra.')
    // No repite al final que no se puede entrar en auto.
    expect(o.sentences.join(' ')).not.toContain('Ojo')
    const e = entryOrientation('av-el-ejercito', data, model)!
    expect(e.type).toBe('entrada')
    expect(e.sentences[0]).toBe('Entraste por Av. El Ejército: sigues por Independencia.')
  })

  it('dice hasta dónde se puede seguir en auto cuando es solo una parte', () => {
    const larco = entryOrientation('av-larco', data, model)!
    expect(larco.driveUntil).toBe('Orbegoso')
    expect(larco.stopReason).toBe('pedestrian')
    const vera = entryOrientation('av-vera-enriquez', data, model)!
    expect(vera.driveUntil).toBe('Zepita')
    expect(vera.stopReason).toBe('contrary')
    expect(vera.sentences.at(-1)).toBe('En auto puedes seguir de frente solo hasta Zepita; desde ahí Junín va en sentido contrario.')
  })
})

describe('Orientación de cada entrada', () => {
  it('al elegir una entrada, esa avenida queda ABAJO de la pantalla', () => {
    for (const e of model.entries) {
      const view: MapView = { rotationDeg: entryRotation(e), center: e.from, scale: 1, width: 0, height: 0 }
      const out = toScreen(view, e.to) // con el centro en la esquina, esto es "hacia afuera"
      const len = dist(e.from, e.to)
      expect(out.y, e.name).toBeGreaterThan(0.99 * len)
      expect(Math.abs(out.x), e.name).toBeLessThan(0.02 * len)
    }
  })

  it('"Norte arriba" gira 0° y los nombres viejos de la "Vista clásica" llevan a "Norte arriba"', () => {
    expect(perspectiveRotation('north', model)).toBe(0)
    for (const old of ['classic', 'image', 'clasica', 'imagen']) expect(parsePerspective(old)).toBe('north')
    expect(parsePerspective('av-peru')).toBe('entry:av-peru')
    expect(perspectiveRotation('entry:av-peru', model)).toBeCloseTo(entryRotation(model.entries.find((e) => e.id === 'av-peru')!))
  })
})

describe('Buscador', () => {
  const index = buildSearchIndex(data, (c) => CATEGORY_LABELS[c as LandmarkCategory])
  const first = (q: string) => search(index, q)[0]?.target

  it('quita tildes, mayúsculas y puntos', () => {
    expect(normalize('D. de Almagro')).toBe('d de almagro')
    expect(normalize('  BOLÍVAR ')).toBe('bolivar')
    expect(normalize('Av. España')).toBe('av espana')
  })

  it('encuentra aunque se escriba sin tildes', () => {
    expect(first('bolivar')).toEqual({ kind: 'street', id: 'bolivar' })
    expect(first('junin')).toEqual({ kind: 'street', id: 'junin' })
    expect(first('espana')).toEqual({ kind: 'street', id: 'av-espana' })
    expect(first('enriquez')).toEqual({ kind: 'entry', id: 'av-vera-enriquez' })
    expect(first('colon')).toEqual({ kind: 'street', id: 'colon' })
  })

  it('encuentra lugares, nombres completos y esquinas', () => {
    expect(first('catedral')).toEqual({ kind: 'landmark', id: 'catedral-de-trujillo' })
    expect(first('museo jug')).toEqual({ kind: 'landmark', id: 'museo-del-juguete' })
    expect(first('diego de almagro')).toEqual({ kind: 'street', id: 'd-de-almagro' })
    expect(first('pizarro junin')).toEqual({ kind: 'corner', id: 'junin-pizarro' })
  })

  it('las esquinas no aparecen con una sola palabra', () => {
    expect(search(index, 'pizarro').every((r) => r.target.kind !== 'corner')).toBe(true)
  })
})

describe('Lugares principales con el mapa alejado', () => {
  it('son exactamente los 8 elegidos', () => {
    expect(model.landmarks.filter((l) => l.major).map((l) => l.id).sort()).toEqual([
      'catedral-de-trujillo', 'iglesia-san-agustin', 'iglesia-san-francisco', 'iglesia-san-lorenzo',
      'iglesia-santo-domingo', 'municipalidad', 'plaza-de-armas', 'plazuela-el-recreo',
    ])
  })

  it('alejado se ven solo los principales y el elegido; acercado, todos', () => {
    const teatro = model.landmarks.find((l) => l.id === 'teatro-municipal')!
    const catedral = model.landmarks.find((l) => l.id === 'catedral-de-trujillo')!
    expect(landmarkVisible(catedral, 0.3)).toBe(true)
    expect(landmarkVisible(teatro, 0.3)).toBe(false)
    expect(landmarkVisible(teatro, 0.3, 'teatro-municipal')).toBe(true)
    expect(landmarkVisible(teatro, ALL_PLACES_SCALE)).toBe(true)
  })

  it('un ícono escondido no se puede tocar', () => {
    const teatro = model.landmarks.find((l) => l.id === 'teatro-municipal')!
    const far = { ...focusView(teatro.at, 120, 135, 390, 700), scale: 0.4 }
    const hit = pickTarget(model, far, toScreen(far, teatro.at), { icons: true })
    expect(hit?.kind).not.toBe('landmark')
    expect(pickTarget(model, far, toScreen(far, teatro.at), { icons: true, selectedLandmarkId: 'teatro-municipal' }))
      .toEqual({ kind: 'landmark', id: 'teatro-municipal' })
  })
})

describe('Toques y cámara', () => {
  const view = focusView(model.corners.find((c) => c.id === 'junin-pizarro')!.at, 120, 135, 390, 700)
  const S = (p: Pt) => toScreen(view, p)

  it('tocar un ícono, una esquina o una calle devuelve lo que hay ahí', () => {
    const l = model.landmarks.find((x) => x.id === 'teatro-municipal')!
    expect(pickTarget(model, view, S(l.at), { icons: true })).toEqual({ kind: 'landmark', id: 'teatro-municipal' })
    const c = model.corners.find((x) => x.id === 'junin-pizarro')!
    expect(pickTarget(model, view, S(c.at), { icons: false })).toEqual({ kind: 'corner', id: 'junin-pizarro' })
    const seg = model.labelCandidates.find((x) => x.segmentId === 'junin-4')!
    const mid = { x: (seg.points[0].x + seg.points[1].x) / 2, y: (seg.points[0].y + seg.points[1].y) / 2 }
    expect(pickTarget(model, view, S(mid), { icons: false })).toEqual({ kind: 'street', id: 'junin' })
  })

  it('la zona táctil de una calle mide 44 px (22 px a cada lado)', () => {
    const seg = model.labelCandidates.find((x) => x.segmentId === 'junin-4')!
    const [a, b] = seg.points.map(S)
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    const len = dist(a, b)
    const normal = { x: -(b.y - a.y) / len, y: (b.x - a.x) / len }
    const at = (px: number) => ({ x: mid.x + normal.x * px, y: mid.y + normal.y * px })
    expect(pickTarget(model, view, at(20), { icons: false })).toEqual({ kind: 'street', id: 'junin' })
  })

  it('pantalla → plano → pantalla vuelve al mismo punto', () => {
    const p = { x: 120, y: 333 }
    const back = toScreen(view, fromScreen(view, p))
    expect(back.x).toBeCloseTo(p.x)
    expect(back.y).toBeCloseTo(p.y)
  })

  it('al acercar o girar, el punto bajo el dedo no se mueve', () => {
    const finger = { x: 100, y: 200 }
    const under = fromScreen(view, finger)
    for (const v of [zoomAt(view, finger, 2.5), rotateAt(view, finger, 40)]) {
      expect(toScreen(v, under).x).toBeCloseTo(finger.x)
      expect(toScreen(v, under).y).toBeCloseTo(finger.y)
    }
  })

  it('la matriz del fondo coincide con toScreen', () => {
    const [a, b, c, d, e, f] = worldMatrix(view)
    const p = { x: 37, y: -12 }
    expect(a * p.x + c * p.y + e).toBeCloseTo(S(p).x)
    expect(b * p.x + d * p.y + f).toBeCloseTo(S(p).y)
    // Y la matriz "de pantalla a pantalla" lleva lo dibujado con una cámara a otra.
    const v2 = rotateAt(zoomAt(view, { x: 50, y: 60 }, 1.7), { x: 200, y: 100 }, 25)
    const [A, B, C, D, E, F] = screenMatrix(view, v2)
    const q = S(p)
    expect(A * q.x + C * q.y + E).toBeCloseTo(toScreen(v2, p).x)
    expect(B * q.x + D * q.y + F).toBeCloseTo(toScreen(v2, p).y)
  })

  it('gira por el camino más corto', () => {
    expect(angleDelta(350, 10)).toBe(20)
    expect(angleDelta(10, 350)).toBe(-20)
    expect(angleDelta(135, 0)).toBe(-135)
  })
})
