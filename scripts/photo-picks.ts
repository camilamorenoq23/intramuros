// FOTOS PRESELECCIONADAS para las fichas (Fase 5, Paso B, punto 4).
// Criterio: la fachada completa y reconocible desde la calle, de día, en horizontal y, mejor, sin
// personas en primer plano. Cada una dice por qué se eligió. Camila las revisa en la galería interna
// #revisar-fichas (npm run dev); para cambiar una, se cambia aquí y se corre `npm run fotos:descargar`.
// `ref`: el archivo de Wikimedia Commons ("File:…") o la página de Flickr.
// Lugares con candidatas pero SIN preselección (ninguna muestra la fachada desde la calle): ver NO_PICK.

export interface PhotoPick {
  id: string
  provider: 'commons' | 'flickr'
  ref: string
  why: string
  /**
   * Encuadre (Fase 5, cierre): qué parte de la foto se ve en la ficha, en la vista previa y en
   * "Reconócelo". El ARCHIVO no se recorta ni se modifica (las licencias CC piden avisar si se
   * modifica): solo se elige qué parte mostrar. [x, y] en %, de 0 a 100 (50, 50 = el centro).
   */
  focus?: [number, number]
  /** 'contain': la fachada no cabe en ningún recorte; se muestra la foto entera (con bordes). */
  fit?: 'contain'
}

export const photoPicks: PhotoPick[] = [
  { id: 'plaza-de-armas', provider: 'flickr', ref: 'https://www.flickr.com/photos/16405999@N00/66146990', why: 'El monumento al centro y la Catedral detrás: lo que se ve al llegar. De día, horizontal y sin personas cerca.' },
  { id: 'plazuela-el-recreo', provider: 'commons', ref: 'File:Pileta de la Plazuela El Recreo de Trujillo.jpg', why: 'Su pileta de piedra, lo más reconocible de la plazuela. De día y horizontal.' },
  { id: 'paseo-peatonal-pizarro', provider: 'commons', ref: 'File:Jirón Pizarro.jpg', why: 'El paseo a lo largo: adoquines, sin autos y casonas con balcones a los dos lados. Encontrada a mano en Commons (cierre de la Fase 5); las otras dos candidatas eran solo una fachada.' },
  { id: 'catedral-de-trujillo', provider: 'commons', ref: 'File:Cathedral of Trujillo, Peru 02.jpg', why: 'Fachada completa con las dos torres, de día, sin personas delante (una camioneta al costado).' },
  { id: 'iglesia-el-carmen', provider: 'commons', ref: 'File:Monasterio de El Carmen - Fachada.jpg', why: 'Única candidata; muestra la fachada y la esquina desde la calle, de día.' },
  { id: 'iglesia-san-agustin', provider: 'commons', ref: 'File:Iglesia San Agustín - Fachada.jpg', why: 'Única candidata; fachada con sus dos torres desde la esquina, de día.' },
  { id: 'iglesia-la-merced', provider: 'commons', ref: 'File:Iglesia La Merced - Fachada.jpg', why: 'Fachada y torres desde la plazuela, de día y horizontal; las otras son verticales, de noche o de interiores.' },
  { id: 'iglesia-san-francisco', provider: 'commons', ref: 'File:Església de San Francisco de Trujillo.jpg', why: 'Fachada blanca completa con su atrio, de día, sin personas delante. Sobre la puerta dice "Padres Carmelitas": Camila confirmó que sí es San Francisco.' },
  { id: 'iglesia-santo-domingo', provider: 'commons', ref: "File:Església de Santo Domingo des de l'encreuament entre el jirón Bolognesi i el jirón Pizarro de Trujillo02.jpg", why: 'Fachada amarilla con su torre, de día y horizontal; la otra está lejos y con árboles delante.' },
  { id: 'iglesia-santa-clara', provider: 'commons', ref: 'File:Convento de Santa Clara de Trujillo02.jpg', why: 'Torre y fachada completas, horizontal; la de Flickr es vertical. Encuadre: la foto entera (4:3), con la cruz de la torre y la puerta.', focus: [55, 50] },
  { id: 'iglesia-de-belen', provider: 'commons', ref: 'File:IglesiaBelenTrujillo.jpg', why: 'Elegida por Camila (candidata C1): fachada blanca con bordes rojos, sus dos torres y la cúpula, de día.', focus: [55, 50] },
  { id: 'iglesia-santa-ana', provider: 'commons', ref: "File:Façana de l'església de Santa Ana a Trujillo, Perú.jpg", why: 'Elegida por Camila (candidata C2): fachada amarilla de frente, con sus dos torres y la puerta. Encuadre: centrado en la fachada, entre los dos árboles.', focus: [50, 55] },
  { id: 'iglesia-san-lorenzo', provider: 'commons', ref: 'File:IglesiaSanLorenzo.jpg', why: 'Única candidata; fachada desde la esquina, de día.' },
  { id: 'municipalidad', provider: 'commons', ref: 'File:Trujillo Town Hall (Peru).jpg', why: 'Única candidata; fachada completa vista desde la plaza, de día.' },
  { id: 'paraninfo-unt', provider: 'commons', ref: 'File:Trujillo (Peru), 2023 (06).jpg', why: 'Fachada completa desde la calle (2023), de día y horizontal; la mejor de cerca es muy pequeña (551 px).' },
  { id: 'casa-urquiaga', provider: 'commons', ref: 'File:Central Reserve Bank of Peru, Trujillo.jpg', why: 'Fachada azul completa, de día, sin personas delante.' },
  { id: 'palacio-iturregui', provider: 'commons', ref: 'File:Edifici de la confluència entre el jirón Francisco Pizarro i el jirón Junín de Trujillo.jpg', why: 'Es su imagen principal en Wikidata: el edificio entero en la esquina de Pizarro y Junín, de día.' },
  { id: 'casa-de-la-emancipacion', provider: 'commons', ref: 'File:Centro de Convenciones Palacio de Hierro - Fachada.jpg', why: 'Elegida por Camila (candidata C8): la casa entera desde la esquina, con su portada blanca y sus ventanas de reja blanca. (El nombre del archivo dice "Palacio de Hierro", pero es el mismo edificio de la candidata C1.) Encuadre: la portada y la esquina.', focus: [45, 50] },
  { id: 'casa-ganoza-chopitea', provider: 'commons', ref: 'File:Edifici colonial del jirón Independencia amb tribuna de fusta02.jpg', why: 'Única candidata; su portada y su balcón de madera. Tiene autos delante: conviene reemplazarla. Encuadre: la foto entera (4:3), con los leones de lo alto de la portada.', focus: [50, 0] },
  { id: 'teatro-municipal', provider: 'commons', ref: 'File:Teatro Municipal de Trujillo 2023.jpg', why: 'La más reciente (2023): muestra el color actual de la fachada. Es vertical: para que se vea completa (del arco a las gradas), la ficha la muestra entera, con bordes; la horizontal es antigua y de otro color.', fit: 'contain' },
  { id: 'universidad-nacional-de-trujillo', provider: 'commons', ref: 'File:Universidad Nacional de Trujillo.JPG', why: 'Un edificio de la ciudad universitaria desde la calle, de día; las demás son de personas, logos o desde el aire.' },
  { id: 'estadio-mansiche', provider: 'commons', ref: 'File:El estadio Trujillano fue remodelado en el 2004 con una capacidad actual de 25 000 personas.jpg', why: 'Vista desde el aire: la única que muestra el estadio entero (las demás son desde las tribunas).' },
]

/** Con candidatas, pero ninguna sirve para reconocerlo desde la calle (quedan para foto propia). */
export const NO_PICK: Record<string, string> = {
  'mercado-central': 'La única foto es de un puesto de frutas por dentro, con personas en primer plano.',
  'coliseo-gran-chimu': 'La única foto es vertical y tomada desde dentro del estadio.',
  'piscina-olimpica': 'La única foto es del interior, durante una competencia.',
}
