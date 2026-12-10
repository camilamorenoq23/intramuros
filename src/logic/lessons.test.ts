import { describe, expect, it } from 'vitest'
import * as data from '../data/index.ts'
import { buildCityMap } from './cityMap.ts'
import { boldParts, LESSON6_PLACES, LESSONS, lessonMinutes } from './lessons.ts'
import { generateMatching, lessonQuestions } from './lessonQuestions.ts'
import { entryOrientation } from './perspective.ts'
import { portalType } from './portalType.ts'
import { DIRECTION_SIDE, SIDE_NAME } from './questions/facts.ts'
import { migrateProgress, PROGRESS_VERSION, recordLesson, recordSeen } from './questions/progress.ts'
import { createRng } from './questions/random.ts'
import type { QuizContext } from './questions/types.ts'
import { descriptions } from '../data/descriptions.ts'
import { photos } from '../data/photos.ts'

// Pruebas de "Aprender" (Fase 4, Paso 4).
// Lo más importante: los textos de las lecciones dicen lo mismo que los datos del mapa
// (orden de las calles, sentidos, portadas). Si algún día cambian los datos, estas
// pruebas avisan que hay que corregir el texto.

const model = buildCityMap({ ...data, areas: data.mapAreas, buildings: data.landmarkBuildings, references: data.referencePoints })
const ctx: QuizContext = { data, model }
const lesson = (id: string) => LESSONS.find((l) => l.id === id)!
const plain = (id: string) => lesson(id).paragraphs.join(' ').replaceAll('**', '')
const axis = (a: 'horizontal' | 'vertical') => data.streets.filter((s) => s.axis === a).sort((x, y) => x.order - y.order)
/** Para buscar un nombre tal cual dentro de una expresión regular (el punto de "Av." no es comodín). */
const esc = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const nameOf = (id: string) => data.streets.find((s) => s.id === id)!.name

describe('Las lecciones', () => {
  it('son 8, numeradas del 1 al 8, cada una con texto, mapa y 3 preguntas', () => {
    expect(LESSONS.map((l) => l.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(8)
    for (const l of LESSONS) {
      expect(l.paragraphs.length).toBeGreaterThanOrEqual(2)
      expect(l.questions).toHaveLength(3)
    }
  })

  it('cada una dura entre 1 y 5 minutos (tiempo estimado de la lista)', () => {
    for (const l of LESSONS) expect(lessonMinutes(l), l.id).toBeGreaterThanOrEqual(1)
    for (const l of LESSONS) expect(lessonMinutes(l), l.id).toBeLessThanOrEqual(5)
  })

  it('no usan arriba, abajo, izquierda ni derecha (en la app pública se habla de los lados del óvalo)', () => {
    for (const l of LESSONS) {
      const text = [l.title, l.summary, ...l.paragraphs].join(' ').toLowerCase()
      expect(text, l.id).not.toMatch(/\b(arriba|abajo|izquierda|derecha)\b/)
    }
  })

  it('las negritas están bien cerradas (cada ** tiene su pareja)', () => {
    for (const l of LESSONS) for (const p of l.paragraphs) expect(p.split('**').length % 2, p).toBe(1)
    expect(boldParts('La **Av. España** es')).toEqual([
      { text: 'La ', bold: false }, { text: 'Av. España', bold: true }, { text: ' es', bold: false },
    ])
  })

  it('lo que resalta cada mapa existe en los datos', () => {
    const exists = {
      street: (id: string) => data.streets.some((s) => s.id === id),
      landmark: (id: string) => data.landmarks.some((s) => s.id === id),
      corner: (id: string) => data.intersections.some((s) => s.id === id),
      reference: (id: string) => data.referencePoints.some((s) => s.id === id),
    } as Record<string, (id: string) => boolean>
    for (const l of LESSONS) {
      for (const h of l.map.highlights) expect(exists[h.kind]?.(h.id), `${l.id}: ${h.kind} ${h.id}`).toBe(true)
      for (const id of l.map.onlyNames ?? []) expect(exists.street(id), `${l.id}: ${id}`).toBe(true)
    }
  })
})

describe('Lo que enseñan, comparado con los datos', () => {
  it('Lección 1: la Av. España es de doble sentido, hay 14 portadas y el Baluarte Herrera es un resto de la muralla', () => {
    const text = plain('ovalo')
    expect(data.segments.filter((s) => s.streetId === 'av-espana').every((s) => s.flow === 'twoway')).toBe(true)
    expect(text).toContain('doble sentido')
    expect(data.entries).toHaveLength(14)
    expect(text).toContain('hay 14')
    expect(text).toContain('entre 1687 y 1690')
    const herrera = data.referencePoints.find((r) => r.id === 'baluarte-herrera')!
    expect(herrera.kind).toBe('bastion')
    expect(text).toContain('Baluarte Herrera')
    // Portadas (siguen de frente como una calle) y accesos (en T): ninguno se repite.
    expect(data.entries.every((e) => e.continuationOf)).toBe(true)
    expect(data.accesses.length).toBeGreaterThan(0)
    expect(data.accesses.some((a) => data.entries.some((e) => e.name === a.name))).toBe(false)
  })

  it('Lección 2: las 8 horizontales en orden y la frase con sus iniciales', () => {
    const streets = axis('horizontal')
    expect(streets).toHaveLength(8)
    const text = plain('horizontales')
    // Las calles aparecen en el texto en el mismo orden que en los datos.
    const positions = streets.map((s) => text.indexOf(s.name))
    expect(positions.every((p) => p >= 0)).toBe(true)
    expect([...positions].sort((a, b) => a - b)).toEqual(positions)
    expect(SIDE_NAME.top).toBe('Larco') // las horizontales se ordenan desde el lado de Larco
    const words = 'Andrea Baila Diego Observa Gaby Juega Carlos Escucha'.split(' ')
    expect(words.map((w) => w[0])).toEqual(streets.map((s) => s.name[0]))
  })

  it('Lección 3: las 7 verticales en orden, la frase y el Pizarro al medio', () => {
    const streets = axis('vertical')
    expect(streets).toHaveLength(7)
    const text = plain('verticales')
    const positions = streets.map((s) => text.indexOf(s.name))
    expect(positions.every((p) => p >= 0)).toBe(true)
    expect([...positions].sort((a, b) => a - b)).toEqual(positions)
    expect(SIDE_NAME.left).toBe('Atahualpa') // las verticales se ordenan desde el lado de Atahualpa
    const words = 'Gloria Ama Buñuelos Pan Integral Sin Zanahoria'.split(' ')
    expect(words.map((w) => w[0])).toEqual(streets.map((s) => s.name[0]))
    expect(streets[3].id).toBe('pizarro')
  })

  it('Lección 4: los nombres van hacia Atahualpa y los verbos hacia Mansiche; en las verticales, 1.ª, 3.ª, 5.ª y 7.ª hacia Larco', () => {
    const side = (id: string) => {
      const s = data.streets.find((x) => x.id === id)!
      // El Pizarro cambia (para autos va hacia El Recreo y después es peatonal): se mira su parte con autos.
      if (s.direction === 'mixed') {
        const car = data.segments.filter((g) => g.streetId === id && g.flow === 'oneway')
        const ys = car.map((g) => [g.from, g.to].map((c) => data.intersections.find((i) => i.id === c)!.y))
        return ys.every(([a, b]) => b > a) ? 'bottom' : 'top'
      }
      return DIRECTION_SIDE[s.direction as keyof typeof DIRECTION_SIDE]
    }
    const h = axis('horizontal').map((s) => side(s.id))
    expect(h).toEqual(['left', 'right', 'left', 'right', 'left', 'right', 'left', 'right'])
    expect(SIDE_NAME.left).toBe('Atahualpa')
    expect(SIDE_NAME.right).toBe('Mansiche')
    const v = axis('vertical').map((s) => side(s.id))
    expect(v).toEqual(['top', 'bottom', 'top', 'bottom', 'top', 'bottom', 'top'])
    expect(SIDE_NAME.top).toBe('Larco')
    expect(SIDE_NAME.bottom).toBe('El Recreo')
  })

  it('Lección 5: las excepciones son las que dice el texto (y no hay otras)', () => {
    const inner = data.segments.filter((s) => s.streetId !== 'av-espana' && s.flow !== 'oneway')
    const twoway = inner.filter((s) => s.flow === 'twoway')
    const pedestrian = inner.filter((s) => s.flow === 'pedestrian')
    // Doble sentido: solo la última cuadra de Gamarra y de Junín, entre Zepita y la Av. España.
    expect(twoway.map((s) => s.streetId).sort()).toEqual(['gamarra', 'junin'])
    for (const s of twoway) {
      const streets = [s.from, s.to].flatMap((c) => data.intersections.find((i) => i.id === c)!.streets)
      expect(streets).toContain('zepita')
      expect(streets).toContain('av-espana')
    }
    // Peatonal: solo el Pizarro, desde Orbegoso hasta la Av. España.
    expect(new Set(pedestrian.map((s) => s.streetId))).toEqual(new Set(['pizarro']))
    const corners = new Set(pedestrian.flatMap((s) => [s.from, s.to]))
    const crossed = [...corners].flatMap((c) => data.intersections.find((i) => i.id === c)!.streets).filter((x) => x !== 'pizarro')
    expect(new Set(crossed)).toEqual(new Set(['orbegoso', 'gamarra', 'junin', 'colon', 'estete', 'av-espana']))
    const walk = data.landmarks.find((l) => l.id === 'paseo-peatonal-pizarro')!
    expect(walk.streets).toEqual(['pizarro', 'orbegoso', 'gamarra', 'junin', 'colon', 'estete'])
  })

  it('Lección 6: la Plaza de Armas y los 4 lugares de las manzanas que la rodean', () => {
    const plaza = data.landmarks.find((l) => l.id === 'plaza-de-armas')!
    expect([...plaza.streets].sort()).toEqual(['d-de-almagro', 'independencia', 'orbegoso', 'pizarro'])
    // "La Catedral, cruzando Orbegoso": comparte 3 calles con la plaza y la que falta es la de enfrente.
    const across: Record<string, string> = { 'catedral-de-trujillo': 'orbegoso', municipalidad: 'pizarro', 'casa-de-gobierno': 'd-de-almagro', 'hotel-costa-del-sol': 'independencia' }
    for (const [id, street] of Object.entries(across)) {
      const l = data.landmarks.find((x) => x.id === id)!
      const shared = l.streets.filter((s) => plaza.streets.includes(s))
      expect(shared, id).toHaveLength(3)
      expect(shared, id).toContain(street)
      // La calle que se cruza es la que queda entre los dos: la plaza tiene la calle opuesta y el lugar no.
      const opposite = plaza.streets.find((s) => !l.streets.includes(s))!
      expect(data.streets.find((s) => s.id === opposite)!.axis, id).toBe(data.streets.find((s) => s.id === street)!.axis)
    }
    for (const id of [...LESSON6_PLACES, 'casa-urquiaga', 'palacio-iturregui']) expect(data.landmarks.some((l) => l.id === id), id).toBe(true)
    const text = plain('plaza')
    for (const name of ['Catedral', 'Municipalidad', 'Casa de Gobierno', 'Hotel Costa del Sol', 'Casa Urquiaga', 'Palacio Iturregui']) expect(text).toContain(name)
  })

  it('Lección 7: qué portadas son entradas, cuáles salidas y a qué calle llevan', () => {
    const [intro, ins, outs] = lesson('portadas').paragraphs.map((p) => p.replaceAll('**', ''))
    expect(intro).toContain('entrada')
    const type = (id: string) => portalType(data.entries.find((e) => e.id === id)!, data.segments)
    for (const e of data.entries) {
      const street = nameOf(e.continuationOf!)
      const t = type(e.id)
      // Cada portada está en su párrafo (entradas y doble sentido, o salidas), junto a su calle.
      const paragraph = t === 'salida' ? outs : ins
      expect(paragraph, `${e.id} (${t})`).toMatch(new RegExp(`${esc(e.name)} [(](al |a )?${esc(street)}`))
      expect(t === 'salida' ? ins : outs, e.id).not.toContain(e.name)
    }
    expect(type('av-vera-enriquez')).toBe('doble')
    expect(ins).toContain('Av. Vera Enríquez (a Junín) es de doble sentido')
    const drive = Object.fromEntries(data.entries.map((e) => [e.id, entryOrientation(e.id, data, model)!]))
    expect(drive['av-larco'].driveUntil).toBe('Orbegoso')
    expect(drive['av-vera-enriquez'].driveUntil).toBe('Zepita')
    expect(ins).toContain('en auto solo hasta Orbegoso')
    expect(ins).toContain('solo hasta Zepita')
  })

  it('Lección 7: la regla se cumple: en cada lado del óvalo, las entradas y las salidas se turnan', () => {
    const ring = data.intersections.filter((i) => i.streets.includes('av-espana'))
    // Las 4 puntas: cada calle llega a la Av. España por un lado (Atahualpa, Mansiche, Larco o El Recreo).
    const sides = [['horizontal', 'izquierda'], ['horizontal', 'derecha'], ['vertical', 'arriba'], ['vertical', 'abajo']] as const
    let checked = 0
    for (const [ax, end] of sides) {
      const ends = axis(ax).map((s) => {
        const c = ring.find((i) => i.streets.includes(s.id) && i.id.endsWith(`-${end}`))
        return c ? { order: s.order, type: portalType({ intersectionId: c.id, continuationOf: s.id }, data.segments) } : null
      }).filter((x) => x !== null)
      // Dos calles de un solo sentido a 1 (o 3, 5…) de distancia en el orden: una entra y la otra sale.
      for (const a of ends) for (const b of ends) {
        if (a.order >= b.order || a.type === 'doble' || b.type === 'doble' || a.type === 'peatonal' || b.type === 'peatonal') continue
        expect(a.type === b.type, `${ax} ${end}: ${a.order} y ${b.order}`).toBe((b.order - a.order) % 2 === 0)
        checked++
      }
    }
    expect(checked).toBeGreaterThan(40)
    // El ejemplo del texto (lado de Atahualpa).
    const text = plain('portadas')
    expect(text).toContain('D. de Almagro sale (Av. Túpac Yupanqui), Orbegoso entra (Av. Huayna Cápac), Gamarra sale (Jr. Atahualpa) y Junín entra (Jr. Francisco de Zela)')
    const atAtahualpa = (id: string) => portalType({ intersectionId: `espana-${id}-izquierda`, continuationOf: id }, data.segments)
    expect(['d-de-almagro', 'orbegoso', 'gamarra', 'junin'].map(atAtahualpa)).toEqual(['salida', 'entrada', 'salida', 'entrada'])
  })
})

describe('Las preguntas de cada lección (filtro por tema)', () => {
  const SEEDS = Array.from({ length: 15 }, (_, i) => i + 1)

  it('cada lección arma sus 3 preguntas, distintas, con muchas semillas', () => {
    for (const l of LESSONS) {
      for (const seed of SEEDS) {
        const qs = lessonQuestions(ctx, l, seed)
        expect(qs, `${l.id} semilla ${seed}`).toHaveLength(3)
        expect(new Set(qs.map((q) => q.id)).size).toBe(3)
        qs.forEach((q, i) => {
          expect(q.type).toBe(l.questions[i].type)
          expect(q.difficulty).toBe(l.questions[i].difficulty)
          if (l.questions[i].accept) expect(l.questions[i].accept!(q, ctx), q.id).toBe(true)
        })
      }
    }
  })

  it('las preguntas tratan del tema: ejemplos concretos', () => {
    const rng = createRng(3)
    const vertical = new Set(axis('vertical').map((s) => s.id))
    for (let i = 0; i < 20; i++) {
      const q = generateMatching(ctx, rng, lesson('verticales').questions[0])!
      expect(q.body.mode === 'order' && q.body.answer.every((id) => vertical.has(id))).toBe(true)
      const r = generateMatching(ctx, rng, lesson('ovalo').questions[0])!
      expect(r.params.fact).toBe('espana-sentido')
      const f = generateMatching(ctx, rng, lesson('excepciones').questions[0])!
      expect(f.body.mode === 'choice' && ['doble', 'peatonal'].includes(f.body.answer)).toBe(true)
    }
  })
})

describe('Lección 8: los lugares que ves', () => {
  const l8 = lesson('fachadas')
  const text = l8.paragraphs.join(' ')
  it('lo que dice de cada fachada coincide con su descripción, y los dos lugares tienen foto', () => {
    expect(text).toContain('**Catedral** es amarilla, con dos torres')
    expect(descriptions['catedral-de-trujillo'].recognize).toMatch(/amarilla.*dos torres/)
    expect(text).toContain('**Casa Urquiaga** es azul, con rejas blancas')
    expect(descriptions['casa-urquiaga'].recognize).toMatch(/azul con rejas blancas/)
    for (const id of ['catedral-de-trujillo', 'casa-urquiaga']) expect(photos[id], id).toBeDefined()
  })
  it('la Catedral queda cruzando Orbegoso y la Casa Urquiaga cruzando Pizarro, desde la Plaza de Armas', () => {
    const streetsOf = (id: string) => data.landmarks.find((l) => l.id === id)!.streets
    expect(streetsOf('catedral-de-trujillo')).toContain('orbegoso')
    expect(streetsOf('casa-urquiaga')).toContain('pizarro')
    expect(streetsOf('plaza-de-armas')).toEqual(expect.arrayContaining(['orbegoso', 'pizarro']))
    // Cruzando: la manzana de enfrente, no la misma.
    expect(streetsOf('catedral-de-trujillo')).not.toContain('d-de-almagro')
    expect(streetsOf('casa-urquiaga')).not.toContain('independencia')
  })
  it('sus 3 preguntas son de "Reconócelo por la foto", fácil, medio y difícil', () => {
    expect(l8.questions.map((q) => [q.type, q.difficulty])).toEqual([['foto', 'facil'], ['foto', 'medio'], ['foto', 'dificil']])
  })
})

describe('Progreso: lecciones (versión 2) y recorrido guiado (versión 3)', () => {
  const fresh = { seen: { streets: {}, places: {} }, tour: { finished: 0, lastFinishedAt: null, skippedAt: null } }
  it('lo guardado con las versiones 1 y 2 se convierte sin perder intentos ni lecciones', () => {
    expect(PROGRESS_VERSION).toBe(3)
    const attempts = [{ questionId: 'x' }]
    expect(migrateProgress({ version: 1, attempts }, 1)).toEqual({ version: 3, attempts, lessons: {}, ...fresh })
    expect(migrateProgress(undefined, 0)).toEqual({ version: 3, attempts: [], lessons: {}, ...fresh })
    const lessons = { ovalo: { firstDoneAt: 'a', lastDoneAt: 'b', bestCorrect: 3, total: 3 } }
    expect(migrateProgress({ version: 2, attempts, lessons }, 2)).toEqual({ version: 3, attempts, lessons, ...fresh })
    // Lo de la versión 3 se conserva tal cual.
    const v3 = { version: 3, attempts, lessons, seen: { streets: { pizarro: 'c' }, places: {} }, tour: { finished: 2, lastFinishedAt: 'd', skippedAt: null } }
    expect(migrateProgress(v3, 3)).toEqual(v3)
  })

  it('lo visto en el recorrido guarda la fecha de la primera vez', () => {
    const a = recordSeen({ streets: {}, places: {} }, ['pizarro'], ['catedral'], new Date('2026-12-08T10:00:00Z'))
    const b = recordSeen(a, ['pizarro', 'gamarra'], ['catedral'], new Date('2026-12-09T10:00:00Z'))
    expect(b).toEqual({
      streets: { pizarro: '2026-12-08T10:00:00.000Z', gamarra: '2026-12-09T10:00:00.000Z' },
      places: { catedral: '2026-12-08T10:00:00.000Z' },
    })
  })

  it('anota la primera y la última vez, y se queda con el mejor resultado', () => {
    const a = recordLesson({}, 'ovalo', 2, 3, new Date('2026-12-08T10:00:00Z'))
    const b = recordLesson(a, 'ovalo', 1, 3, new Date('2026-12-09T10:00:00Z'))
    expect(b.ovalo).toEqual({ firstDoneAt: '2026-12-08T10:00:00.000Z', lastDoneAt: '2026-12-09T10:00:00.000Z', bestCorrect: 2, total: 3 })
    expect(JSON.parse(JSON.stringify(b))).toEqual(b)
  })
})
