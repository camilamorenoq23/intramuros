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
}

export const photoPicks: PhotoPick[] = [
  { id: 'plaza-de-armas', provider: 'flickr', ref: 'https://www.flickr.com/photos/16405999@N00/66146990', why: 'El monumento al centro y la Catedral detrás: lo que se ve al llegar. De día, horizontal y sin personas cerca.' },
  { id: 'plazuela-el-recreo', provider: 'commons', ref: 'File:Pileta de la Plazuela El Recreo de Trujillo.jpg', why: 'Su pileta de piedra, lo más reconocible de la plazuela. De día y horizontal.' },
  { id: 'paseo-peatonal-pizarro', provider: 'commons', ref: "File:Façana d'edifici´del jirón Francisco Pizarro de Trujillo 03.jpg", why: 'Una casona del paseo con su balcón de madera, como se ve caminando. Única opción con la calle; no muestra todo el paseo.' },
  { id: 'catedral-de-trujillo', provider: 'commons', ref: 'File:Cathedral of Trujillo, Peru 02.jpg', why: 'Fachada completa con las dos torres, de día, sin personas delante (una camioneta al costado).' },
  { id: 'iglesia-el-carmen', provider: 'commons', ref: 'File:Monasterio de El Carmen - Fachada.jpg', why: 'Única candidata; muestra la fachada y la esquina desde la calle, de día.' },
  { id: 'iglesia-san-agustin', provider: 'commons', ref: 'File:Iglesia San Agustín - Fachada.jpg', why: 'Única candidata; fachada con sus dos torres desde la esquina, de día.' },
  { id: 'iglesia-la-merced', provider: 'commons', ref: 'File:Iglesia La Merced - Fachada.jpg', why: 'Fachada y torres desde la plazuela, de día y horizontal; las otras son verticales, de noche o de interiores.' },
  { id: 'iglesia-san-francisco', provider: 'commons', ref: 'File:Església de San Francisco de Trujillo.jpg', why: 'Fachada blanca completa con su atrio, de día, sin personas delante. OJO: sobre la puerta dice "Padres Carmelitas"; confirmar que es San Francisco.' },
  { id: 'iglesia-santo-domingo', provider: 'commons', ref: "File:Església de Santo Domingo des de l'encreuament entre el jirón Bolognesi i el jirón Pizarro de Trujillo02.jpg", why: 'Fachada amarilla con su torre, de día y horizontal; la otra está lejos y con árboles delante.' },
  { id: 'iglesia-santa-clara', provider: 'commons', ref: 'File:Convento de Santa Clara de Trujillo02.jpg', why: 'Torre y fachada completas, horizontal; la de Flickr es vertical.' },
  { id: 'iglesia-de-belen', provider: 'commons', ref: "File:Façana de l'Iglesia-Monasterio de Belén, Trujillo (Peru)02.jpg", why: 'Fachada de frente, con sus dos torres, sin personas delante.' },
  { id: 'iglesia-santa-ana', provider: 'commons', ref: "File:Façana de l'església de Santa Ana a Trujillo, Perú02.jpg", why: 'Fachada amarilla de frente, completa y horizontal, sin árboles que la tapen.' },
  { id: 'iglesia-san-lorenzo', provider: 'commons', ref: 'File:IglesiaSanLorenzo.jpg', why: 'Única candidata; fachada desde la esquina, de día.' },
  { id: 'municipalidad', provider: 'commons', ref: 'File:Trujillo Town Hall (Peru).jpg', why: 'Única candidata; fachada completa vista desde la plaza, de día.' },
  { id: 'paraninfo-unt', provider: 'commons', ref: 'File:Trujillo (Peru), 2023 (06).jpg', why: 'Fachada completa desde la calle (2023), de día y horizontal; la mejor de cerca es muy pequeña (551 px).' },
  { id: 'casa-urquiaga', provider: 'commons', ref: 'File:Central Reserve Bank of Peru, Trujillo.jpg', why: 'Fachada azul completa, de día, sin personas delante.' },
  { id: 'palacio-iturregui', provider: 'commons', ref: 'File:Edifici de la confluència entre el jirón Francisco Pizarro i el jirón Junín de Trujillo.jpg', why: 'Es su imagen principal en Wikidata: el edificio entero en la esquina de Pizarro y Junín, de día.' },
  { id: 'casa-de-la-emancipacion', provider: 'commons', ref: 'File:EmancipationHouse2.jpg', why: 'Fachada amarilla con su ventana de reja blanca, la misma que se ve en Street View. Una persona al costado.' },
  { id: 'casa-ganoza-chopitea', provider: 'commons', ref: 'File:Edifici colonial del jirón Independencia amb tribuna de fusta02.jpg', why: 'Única candidata; su portada y su balcón de madera. Tiene autos delante: conviene reemplazarla.' },
  { id: 'teatro-municipal', provider: 'commons', ref: 'File:Teatro Municipal de Trujillo 2023.jpg', why: 'La más reciente (2023): muestra el color actual de la fachada. Es vertical (la ficha la recorta); la horizontal es antigua y de otro color.' },
  { id: 'universidad-nacional-de-trujillo', provider: 'commons', ref: 'File:Universidad Nacional de Trujillo.JPG', why: 'Un edificio de la ciudad universitaria desde la calle, de día; las demás son de personas, logos o desde el aire.' },
  { id: 'estadio-mansiche', provider: 'commons', ref: 'File:El estadio Trujillano fue remodelado en el 2004 con una capacidad actual de 25 000 personas.jpg', why: 'Vista desde el aire: la única que muestra el estadio entero (las demás son desde las tribunas).' },
]

/** Con candidatas, pero ninguna sirve para reconocerlo desde la calle (quedan para foto propia). */
export const NO_PICK: Record<string, string> = {
  'mercado-central': 'La única foto es de un puesto de frutas por dentro, con personas en primer plano.',
  'coliseo-gran-chimu': 'La única foto es vertical y tomada desde dentro del estadio.',
  'piscina-olimpica': 'La única foto es del interior, durante una competencia.',
}
