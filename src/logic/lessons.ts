import type { MapTarget } from './explore.ts'
import { generate, GENERATORS } from './questions/engine.ts'
import { createRng } from './questions/random.ts'
import type { Difficulty, Question, QuestionType, QuizContext, Rng } from './questions/types.ts'

// "Aprender" (Fase 4, Paso 4): 8 lecciones cortas, una tras otra (la 8, de la Fase 5: las fotos).
// Cada lección tiene:
// - un mapa que resalta su tema;
// - un texto de 2 o 3 párrafos (lo que va entre ** ** se ve en negrita);
// - 3 preguntas de ese tema, hechas con los generadores de Practicar y un FILTRO POR TEMA:
//   se genera una pregunta del tipo pedido y, si no trata del tema de la lección, se sortea
//   otra (por ejemplo, "una Escalera, pero solo con calles verticales").
// Los textos se comprueban contra los datos en lessons.test.ts (orden de las calles,
// sentidos, portadas), para que la lección nunca enseñe algo que el mapa contradice.

/** Cómo se ve el mapa de la lección mientras lees. */
/**
 * El mapa de una lección. Empieza con la perspectiva que la persona eligió en Explorar (o
 * "Norte arriba") y se puede girar como en Explorar (Ajustes 2, Paso 3).
 */
export interface LessonMap {
  /** Lo que se resalta. */
  highlights: MapTarget[]
  /** ¿Se ven los nombres de las calles? */
  names: boolean
  /** Si viene, solo se ven los nombres de estas calles. */
  onlyNames?: string[]
  /** ¿Se ven los íconos de los lugares? */
  places: boolean
  /**
   * Portadas y accesos con nombre: 'all' = todos; una lista = esos (los demás, atenuados y sin
   * nombre). Sin esto, solo la portada desde la que se mira el mapa (si se mira desde una).
   */
  focusEntries?: string[] | 'all'
  /** ¿Las flechas se animan, como autos que avanzan? */
  traffic?: boolean
}

/** Una de las 3 preguntas: de qué tipo, qué dificultad y qué tema tiene que tocar. */
export interface LessonQuestion {
  type: QuestionType
  difficulty: Difficulty
  /** ¿Esta pregunta trata del tema de la lección? (Sin esto, sirve cualquiera del tipo.) */
  accept?: (q: Question, ctx: QuizContext) => boolean
}

export interface Lesson {
  /** Id estable: se usa para guardar el progreso. */
  id: string
  /** 1 a 8 (también es su dirección: #aprender/1). */
  number: number
  title: string
  /** Una frase que resume la lección (en la lista de lecciones). */
  summary: string
  paragraphs: string[]
  map: LessonMap
  questions: [LessonQuestion, LessonQuestion, LessonQuestion]
}

// ── Ayudas para los filtros ─────────────────────────────────────────

const RING = 'av-espana'
const fact = (name: string) => (q: Question) => q.params.fact === name
const axisOf = (ctx: QuizContext, streetId: unknown) => ctx.data.streets.find((s) => s.id === streetId)?.axis
const streetOnAxis = (axis: 'horizontal' | 'vertical') => (q: Question, ctx: QuizContext) => axisOf(ctx, q.params.street) === axis
const segmentOf = (ctx: QuizContext, id: unknown) => ctx.data.segments.find((s) => s.id === id)

/** Lugares de la lección 6: los principales y los que nombra el texto. */
export const LESSON6_PLACES = ['casa-de-gobierno', 'hotel-costa-del-sol']
const lesson6Place = (q: Question, ctx: QuizContext) => {
  const l = ctx.data.landmarks.find((x) => x.id === q.params.landmark)
  return !!l && (!!l.major || LESSON6_PLACES.includes(l.id))
}

/** Calles horizontales, verticales y las que siguen a cada portada (para resaltarlas). */
const HORIZONTAL = ['a-ugarte', 'bolognesi', 'd-de-almagro', 'orbegoso', 'gamarra', 'junin', 'colon', 'estete']
const VERTICAL = ['grau', 'ayacucho', 'bolivar', 'pizarro', 'independencia', 'san-martin', 'zepita']
const PORTAL_STREETS = ['pizarro', 'd-de-almagro', 'orbegoso', 'junin', 'san-martin', 'independencia', 'bolivar', 'ayacucho', 'gamarra', 'bolognesi']
/** Las 14 portadas (lección 7: todas con nombre; los accesos, atenuados). */
const PORTALS = [
  'av-larco', 'av-mansiche', 'av-vera-enriquez', 'av-miraflores', 'av-el-ejercito', 'av-peru', 'jr-union', 'jr-atahualpa',
  'jr-francisco-de-zela', 'av-pedro-muniz', 'av-tupac-yupanqui', 'av-huayna-capac', 'jr-salaverry', 'av-agricultura',
]
const street = (id: string): MapTarget => ({ kind: 'street', id })

// ── Las 8 lecciones ─────────────────────────────────────────────────

export const LESSONS: Lesson[] = [
  {
    id: 'ovalo',
    number: 1,
    title: 'El óvalo y la muralla',
    summary: 'Qué es el Centro Histórico, la muralla, las portadas y los accesos.',
    paragraphs: [
      'El Centro Histórico de Trujillo es todo lo que queda dentro de la **Av. España**: el óvalo resaltado en el mapa. La Av. España es de **doble sentido**: los autos la recorren en las dos direcciones.',
      'Esa avenida sigue el trazo de la **muralla** que rodeó la ciudad, construida entre **1687 y 1690**. Por eso esta app se llama **Intramuros**: «dentro de los muros». Todavía quedan restos, como el **Baluarte Herrera**, junto a la Av. España, cerca de la Av. Miraflores (en el mapa, con forma de baluarte).',
      'A la Av. España llegan avenidas y jirones de afuera. Los que siguen de frente, cruzando la Av. España, como una calle del centro son las **portadas**, las puertas del óvalo (marca de arco): hay 14. Los que llegan sin seguir de frente, en forma de T, son los **accesos** (marca redonda, con el nombre más suave).',
    ],
    map: {
      highlights: [street(RING), { kind: 'reference', id: 'baluarte-herrera' }],
      names: true, onlyNames: [RING], places: false, focusEntries: 'all',
    },
    questions: [
      { type: 'verdadero-falso', difficulty: 'facil', accept: fact('espana-sentido') },
      { type: 'verdadero-falso', difficulty: 'facil', accept: fact('entrada') },
      { type: 'ubicalo', difficulty: 'facil' },
    ],
  },
  {
    id: 'horizontales',
    number: 2,
    title: 'Las calles horizontales, en orden',
    summary: 'Las 8 calles que van del lado de Moche al lado de Mansiche.',
    paragraphs: [
      'Las calles que van del lado de Moche al lado de Mansiche son 8. Desde el lado de Larco hacia el lado de El Recreo: **A. Ugarte, Bolognesi, D. de Almagro, Orbegoso, Gamarra, Junín, Colón y Estete**.',
      'Para recordarlas: **«Andrea Baila, Diego Observa, Gaby Juega, Carlos Escucha»**. Cada palabra empieza con la letra de una calle: A, B, D, O, G, J, C, E.',
    ],
    map: {
      highlights: HORIZONTAL.map(street),
      names: true, onlyNames: HORIZONTAL, places: false,
    },
    questions: [
      { type: 'escalera', difficulty: 'facil', accept: (q) => q.params.axis === 'horizontal' },
      { type: 'verdadero-falso', difficulty: 'medio', accept: (q, ctx) => q.params.fact === 'entre' && axisOf(ctx, q.params.a) === 'horizontal' },
      { type: 'ubicalo', difficulty: 'facil', accept: streetOnAxis('horizontal') },
    ],
  },
  {
    id: 'verticales',
    number: 3,
    title: 'Las calles verticales, en orden',
    summary: 'Las 7 calles que van del lado de Larco al lado de El Recreo.',
    paragraphs: [
      'Las calles que van del lado de Larco al lado de El Recreo son 7. Desde el lado de Moche hacia el lado de Mansiche: **Grau, Ayacucho, Bolívar, Pizarro, Independencia, San Martín y Zepita**.',
      'Para recordarlas: **«Gloria Ama Buñuelos, Pan Integral Sin Zanahoria»**. El **Pizarro** queda justo al medio, con 3 calles a cada lado.',
    ],
    map: {
      highlights: VERTICAL.map(street),
      names: true, onlyNames: VERTICAL, places: false,
    },
    questions: [
      { type: 'escalera', difficulty: 'facil', accept: (q) => q.params.axis === 'vertical' },
      { type: 'verdadero-falso', difficulty: 'medio', accept: (q, ctx) => q.params.fact === 'entre' && axisOf(ctx, q.params.a) === 'vertical' },
      { type: 'ubicalo', difficulty: 'medio', accept: streetOnAxis('vertical') },
    ],
  },
  {
    id: 'sentidos',
    number: 4,
    title: 'Los sentidos se turnan',
    summary: 'Una calle va, la siguiente vuelve: cómo saber el sentido de cada una.',
    paragraphs: [
      'Dentro del óvalo, cada calle va en un solo sentido, y se turnan: una va, la siguiente vuelve. Mira cómo avanzan las flechas en el mapa.',
      'En la frase de las horizontales, **los nombres** (Andrea, Diego, Gaby, Carlos) van **hacia el lado de Moche**, y **los verbos** (Baila, Observa, Juega, Escucha) van **hacia el lado de Mansiche**.',
      'En la frase de las verticales, las palabras 1.ª, 3.ª, 5.ª y 7.ª (**Gloria, Buñuelos, Integral, Zanahoria**) van **hacia el lado de Larco**, y las otras (Ama, Pan, Sin) van **hacia el lado de El Recreo**.',
    ],
    map: {
      highlights: [],
      names: true, places: false, traffic: true,
    },
    questions: [
      { type: 'flechas', difficulty: 'facil', accept: (q, ctx) => segmentOf(ctx, q.params.segment)?.flow === 'oneway' },
      { type: 'verdadero-falso', difficulty: 'dificil', accept: fact('sentido') },
      { type: 'flechas', difficulty: 'medio' },
    ],
  },
  {
    id: 'excepciones',
    number: 5,
    title: 'Las excepciones',
    summary: 'La Av. España, dos cuadras de doble sentido y el Paseo Peatonal Pizarro.',
    paragraphs: [
      'Hay tres excepciones a la regla. La **Av. España** es de doble sentido en todo el óvalo.',
      '**Gamarra** y **Junín** son de doble sentido en su última cuadra del lado de Mansiche, entre **Zepita** y la Av. España. Por esa cuadra de Junín se entra desde la Av. Vera Enríquez.',
      'El **Pizarro** es peatonal desde **Orbegoso** hasta la Av. España del lado de El Recreo: es el **Paseo Peatonal Pizarro**. Entre la Av. España del lado de Larco y Orbegoso, en cambio, sí pasan autos.',
    ],
    map: {
      highlights: [
        street(RING),
        { kind: 'landmark', id: 'paseo-peatonal-pizarro' },
        { kind: 'corner', id: 'gamarra-zepita' }, { kind: 'corner', id: 'espana-gamarra-derecha' },
        { kind: 'corner', id: 'junin-zepita' }, { kind: 'corner', id: 'espana-junin-derecha' },
      ],
      names: true, onlyNames: [RING, 'gamarra', 'junin', 'zepita', 'pizarro', 'orbegoso'], places: false,
    },
    questions: [
      { type: 'flechas', difficulty: 'facil', accept: (q, ctx) => { const f = segmentOf(ctx, q.params.segment)?.flow; return !!f && f !== 'oneway' } },
      { type: 'verdadero-falso', difficulty: 'medio', accept: fact('paseo') },
      {
        // Doblar en una esquina donde la calle tiene una cuadra de doble sentido o peatonal.
        type: 'flechas', difficulty: 'dificil',
        accept: (q, ctx) => ctx.data.segments.some((s) =>
          s.streetId === q.params.street && (s.from === q.params.corner || s.to === q.params.corner) && s.flow !== 'oneway'),
      },
    ],
  },
  {
    id: 'plaza',
    number: 6,
    title: 'La Plaza de Armas y los lugares clave',
    summary: 'El centro del óvalo y los lugares que te ayudan a ubicarte.',
    paragraphs: [
      'La **Plaza de Armas** está al centro: entre **D. de Almagro y Orbegoso**, y entre **Pizarro e Independencia**.',
      'Cada manzana que la rodea tiene un lugar importante: la **Catedral**, cruzando Orbegoso; la **Municipalidad**, cruzando Pizarro; la **Casa de Gobierno**, cruzando D. de Almagro, y el **Hotel Costa del Sol**, cruzando Independencia.',
      'Alrededor hay iglesias, casonas (como la **Casa Urquiaga** y el **Palacio Iturregui**), plazuelas, museos, bancos y colegios. Cada ícono del mapa es un lugar que te sirve para ubicarte.',
    ],
    map: {
      highlights: [{ kind: 'landmark', id: 'plaza-de-armas' }],
      names: true, onlyNames: ['d-de-almagro', 'orbegoso', 'pizarro', 'independencia'], places: true,
    },
    questions: [
      { type: 'quien-soy', difficulty: 'facil', accept: lesson6Place },
      { type: 'ubicalo', difficulty: 'dificil', accept: lesson6Place },
      { type: 'verdadero-falso', difficulty: 'medio', accept: (q, ctx) => q.params.fact === 'manzana' && lesson6Place(q, ctx) },
    ],
  },
  {
    id: 'portadas',
    number: 7,
    title: 'Entradas y salidas',
    summary: 'Por qué portadas entran los autos, por cuáles salen y la regla que las ordena.',
    paragraphs: [
      'Cada **portada** sigue de frente como una calle del centro. Si esa calle se aleja de la Av. España, la portada es una **entrada**: los autos entran (señal verde, la flecha apunta al centro). Si la calle va hacia la Av. España, es una **salida**: los autos salen (señal roja); a pie sí se entra.',
      '**Entradas:** Av. Larco (al Pizarro, en auto solo hasta Orbegoso), Av. El Ejército (a Independencia), Av. Perú (a Bolívar), Jr. Francisco de Zela (a Junín), Av. Huayna Cápac (a Orbegoso), Jr. Salaverry (a D. de Almagro) y Av. Agricultura (a Colón). La Av. Vera Enríquez (a Junín) es de **doble sentido**: entras en auto, pero solo hasta Zepita.',
      '**Salidas:** Av. Túpac Yupanqui (D. de Almagro), Av. Mansiche (Orbegoso), Av. Miraflores (San Martín), Jr. Unión (Ayacucho), Jr. Atahualpa (Gamarra) y Av. Pedro Muñiz (Bolognesi).',
      '**La regla:** como los sentidos se turnan, en cada lado del óvalo las calles que llegan a la Av. España también se turnan: una entra y la siguiente sale. Del lado de Moche, por ejemplo: D. de Almagro sale (Av. Túpac Yupanqui), Orbegoso entra (Av. Huayna Cápac), Gamarra sale (Jr. Atahualpa) y Junín entra (Jr. Francisco de Zela).',
    ],
    map: {
      highlights: [],
      names: true, onlyNames: [RING, ...PORTAL_STREETS], places: false, focusEntries: PORTALS,
    },
    questions: [
      { type: 'verdadero-falso', difficulty: 'facil', accept: fact('portal-auto') },
      { type: 'verdadero-falso', difficulty: 'dificil', accept: fact('entrar-en-auto') },
      { type: 'brujula', difficulty: 'facil' },
    ],
  },
  {
    id: 'fachadas',
    number: 8,
    title: 'Los lugares que ves',
    summary: 'Reconocer los lugares por su fachada, como los ves al caminar.',
    paragraphs: [
      'Cada lugar tiene una **cara**: su fachada. Si la reconoces, sabes dónde estás aunque no veas el letrero de la calle.',
      'Fíjate en lo que no cambia: el **color**, las **torres** y la **puerta**. La **Catedral** es amarilla, con dos torres, cruzando Orbegoso desde la Plaza de Armas. La **Casa Urquiaga** es azul, con rejas blancas, cruzando Pizarro.',
      'En Explorar, la ficha de cada lugar tiene su foto y una línea de **cómo reconocerlo**. Cada foto lleva el nombre de quien la tomó.',
    ],
    map: {
      highlights: [{ kind: 'landmark', id: 'catedral-de-trujillo' }, { kind: 'landmark', id: 'casa-urquiaga' }, { kind: 'landmark', id: 'plaza-de-armas' }],
      names: true, onlyNames: ['d-de-almagro', 'orbegoso', 'pizarro', 'independencia'], places: true,
    },
    questions: [
      { type: 'foto', difficulty: 'facil' },
      { type: 'foto', difficulty: 'medio' },
      { type: 'foto', difficulty: 'dificil' },
    ],
  },
]

export const lessonByNumber = (n: number): Lesson | undefined => LESSONS.find((l) => l.number === n)

/**
 * Tiempo estimado de una lección, en minutos (para la lista de Aprender): leer el texto a
 * 150 palabras por minuto (con calma, mirando el mapa) y medio minuto por pregunta.
 */
export function lessonMinutes(lesson: Lesson): number {
  const words = lesson.paragraphs.join(' ').split(/\s+/).filter(Boolean).length
  return Math.max(1, Math.round(words / 150 + lesson.questions.length * 0.5))
}

// ── Filtro por tema ─────────────────────────────────────────────────

/**
 * Una pregunta de un tipo y dificultad que cumpla el filtro de la lección. Se sortea una y
 * otra vez hasta que alguna sirva (hasta 3000 intentos: algunos temas son poco frecuentes,
 * como "una cuadra de doble sentido").
 */
export function generateMatching(ctx: QuizContext, rng: Rng, spec: LessonQuestion, avoid: Set<string> = new Set()): Question | null {
  if (!spec.accept) return generate(ctx, rng, spec.type, spec.difficulty, avoid)
  for (let tries = 0; tries < 3000; tries++) {
    const q = GENERATORS[spec.type](ctx, rng, spec.difficulty)
    if (q && !avoid.has(q.id) && spec.accept(q, ctx)) return q
  }
  return null
}

/** Las 3 preguntas de una lección (la misma semilla da las mismas preguntas). */
export function lessonQuestions(ctx: QuizContext, lesson: Lesson, seed: number): Question[] {
  const rng = createRng(seed)
  const used = new Set<string>()
  const out: Question[] = []
  for (const spec of lesson.questions) {
    const q = generateMatching(ctx, rng, spec, used)
    if (q) {
      used.add(q.id)
      out.push(q)
    }
  }
  return out
}

/** Divide un párrafo en trozos normales y en negrita ("**así**"). */
export function boldParts(text: string): { text: string; bold: boolean }[] {
  return text.split('**').map((t, i) => ({ text: t, bold: i % 2 === 1 })).filter((p) => p.text !== '')
}
