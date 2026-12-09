// Descripciones de las fichas (Fase 5, Paso B, punto 1). Escritas con palabras propias.
// - about: qué es y por qué importa (un dato distintivo), en 1 o 2 frases.
// - recognize: "Cómo reconocerlo": rasgos que se VEN (revisados en la foto elegida o en Street View).
// - seenIn: dónde se revisaron esos rasgos.
// - facts: cada dato de `about` con su fuente. Regla: todo año, siglo, estilo o fecha lleva DOS
//   fuentes que coinciden (una prueba lo revisa). Lo que no se pudo confirmar NO está aquí
//   (lista en referencia/descripciones-borrador.md).
// Bancos, comercios y colegios: una frase útil (qué es y cómo reconocerlo), sin historia.

export interface DescriptionSource { label: string; url: string }
export interface PlaceDescription {
  about: string
  recognize?: string
  seenIn?: 'foto' | 'street-view'
  facts: { claim: string; sources: DescriptionSource[] }[]
}

// Fuentes (las que se repiten).
const LP = (label: string, path: string): DescriptionSource => ({ label: `Lonely Planet: ${label}`, url: `https://www.lonelyplanet.com/peru/${path}` })
const FROMMERS = (label: string, slug: string): DescriptionSource => ({ label: `Frommer's: ${label}`, url: `https://www.frommers.com/destinations/trujillo-peru/attractions/${slug}` })
const ENWIKI = (label: string, page: string): DescriptionSource => ({ label: `Wikipedia (inglés): ${label}`, url: `https://en.wikipedia.org/wiki/${page}` })

const S = {
  lpCatedral: LP('Basílica Menor Catedral', 'north-coast/trujillo/attractions/basilica-menor-catedral/a/poi-sig/1352772/363418'),
  wikiCatedral: ENWIKI('Cathedral of Trujillo', 'Cathedral_of_Trujillo'),
  lpMerced: LP('Iglesia de La Merced', 'north-coast/trujillo/attractions/iglesia-de-la-merced/a/poi-sig/466762/363418'),
  frMerced: FROMMERS('Iglesia de la Merced', 'iglesia-de-la-merced'),
  lpAgustin: LP('Iglesia de San Agustín', 'trujillo/attractions/iglesia-de-san-agustin/a/poi-sig/466764/363418'),
  agustinos: { label: 'Archivo Agustiniano (Valladolid), 1978', url: 'https://www.agustinosvalladolid.es/estudio/investigacion/archivoagustiniano/archivofondos/archivo1978/archivo_1978_08.pdf' },
  andinaIglesias: { label: 'Andina: iglesias de Trujillo', url: 'https://andina.pe/ingles/noticia-papa-francisco-oportunidad-para-visitar-las-iglesias-de-ciudad-trujillo-696626.aspx' },
  frCarmen: FROMMERS('Iglesia y Monasterio El Carmen', 'iglesia-y-monasterio-el-carmen'),
  foCarmen: { label: "Fodor's: Monasterio El Carmen", url: 'https://www.fodors.com/world/south-america/peru/the-north-coast-and-northern-highlands/things-to-do/sights/reviews/monasterio-el-carmen-445287' },
  wikiPlaza: ENWIKI('Plaza de Armas of Trujillo', 'Plaza_de_Armas_of_Trujillo_(Peru)'),
  wikiMonumento: ENWIKI('Freedom Monument (Trujillo)', 'Freedom_Monument_(Trujillo)'),
  correoMonumento: { label: 'Panamericana: inscripciones del Monumento a la Libertad', url: 'https://panamericana.pe/cultura/428642-descubren-inscripciones-historicas-monumento-libertad-trujillo' },
  andinaLugares: { label: 'Andina: 10 lugares para conocer en Trujillo', url: 'https://andina.pe/agencia/noticia-trujillo-estos-son-los-10-mejores-lugares-para-conocer-y-disfrutar-esta-notable-ciudad-1044516.aspx' },
  wikiRecreo: ENWIKI('Plazuela El Recreo', 'Plazuela_El_Recreo'),
  wikiIndependencia: ENWIKI('Independence of Trujillo', 'Independence_of_Trujillo'),
  peruanoIndependencia: { label: 'El Peruano: Trujillo y Lambayeque, primeras en celebrar el Bicentenario', url: 'https://elperuano.pe/noticia/112592-por-que-trujillo-y-lambayeque-son-las-primeras-en-celebrar-el-bicentenario-de-la-independencia' },
  historyHitEmancipacion: { label: 'History Hit: Casa de la Emancipación', url: 'https://www.historyhit.com/locations/casa-de-la-emancipacion/' },
  lpEmancipacion: LP('Casa de la Emancipación', 'trujillo/attractions/casa-de-la-emancipacion/a/poi-sig/466748/363418'),
  bbvaEmancipacion: { label: 'BBVA: reabre la Casa de la Emancipación', url: 'https://www.bbva.com/es/pe/map-cusco-y-la-casa-de-la-emancipacion-reabren-sus-puertas-al-publico/' },
  lpUrquiaga: LP('Casa de Urquiaga', 'north-coast/trujillo/attractions/casa-de-urquiaga/a/poi-sig/466752/363418'),
  frUrquiaga: FROMMERS('Casa Urquiaga (Casa Calonge)', 'casa-urquiaga-casa-calonge'),
  foUrquiaga: { label: "Fodor's: Casa Urquiaga", url: 'https://www.fodors.com/world/south-america/peru/the-north-coast-and-northern-highlands/things-to-do/sights/reviews/casa-urquiaga-445265' },
  lpIturregui: LP('Palacio Iturregui', 'trujillo/attractions/palacio-iturregui/a/poi-sig/466776/363418'),
  frIturregui: FROMMERS('Palacio Iturregui', 'palacio-iturregui'),
  foNorte: { label: "Fodor's: lugares de la costa norte", url: 'https://fodors.fodors.com/world/south-america/peru/the-north-coast-and-northern-highlands/things-to-do/sights/free' },
  michelinGanoza: { label: 'Guía Michelin: Casa Ganoza Chopitea', url: 'https://www.viamichelin.ie/maps/tourist-attractions/poi/trujillo-_-40d27aba7193' },
  aciSeminario: { label: 'ACI Prensa: carta al Seminario de Trujillo', url: 'https://www.aciprensa.com/noticias/118847/leon-xiv-escribe-al-seminario-peruano-de-trujillo-el-sacerdocio-es-un-don-total-de-la-existencia' },
  pucpSeminario: { label: 'Repositorio PUCP (historia del seminario)', url: 'https://repositorio.pucp.edu.pe/bitstreams/d3acde42-a736-4c9f-b538-3c0d58070aed/download' },
  atlasJuguete: { label: 'Atlas Obscura: Museo del Juguete', url: 'https://www.atlasobscura.com/places/museo-del-juguete' },
  rppJuguete: { label: 'RPP: la Navidad y el Museo del Juguete', url: 'https://rpp.pe/peru/actualidad/la-navidad-y-el-museo-del-juguete-en-trujillo-noticia-430457' },
  andinaChavez: { label: 'Andina: Gerardo Chávez y los juguetes artesanales', url: 'https://andina.pe/agencia/noticia-los-juguetes-artesanales-son-un-arte-afirma-gerardo-chavez-334535.aspx' },
  peruanoUnt: { label: 'El Peruano: la Universidad Nacional de Trujillo', url: 'https://elperuano.pe/noticia/243219-la-universidad-nacional-de-trujillo' },
  expresoUnt: { label: 'Expreso: la bicentenaria Universidad Nacional de Trujillo', url: 'https://www.expreso.com.pe/opinion/la-bicentenaria-universidad-nacional-de-trujillo/' },
  wikiEstadio: ENWIKI('Estadio Mansiche', 'Estadio_Mansiche'),
  sportsdbEstadio: { label: 'TheSportsDB: Estadio Mansiche', url: 'https://www.thesportsdb.com/venue/16707' },
  wikiMuralla: ENWIKI('Wall of Trujillo', 'Wall_of_Trujillo'),
  andinaMuralla: { label: 'Andina: afectación a la muralla colonial', url: 'https://andina.pe/Agencia/noticia-atentado-cultural-trujillo-expertos-confirman-hubo-afectacion-a-muralla-colonial-961831.aspx' },
  andinaBaluarte: { label: 'Andina: rejas que protegían la muralla colonial', url: 'https://andina.pe/agencia/noticia-especialistas-investigan-atentado-contra-rejas-protegian-muralla-colonial-trujillo-961809.aspx' },
}

export const descriptions: Record<string, PlaceDescription> = {
  // ── Plazas y paseo ──
  'plaza-de-armas': {
    about: 'Es la plaza principal del Centro Histórico. En medio está el Monumento a la Libertad, obra del escultor alemán Edmund Moeller.',
    recognize: 'Una estatua alta en el centro, rodeada de jardines. En uno de sus lados está la Catedral amarilla.',
    seenIn: 'foto',
    facts: [
      { claim: 'El Monumento a la Libertad es obra del escultor alemán Edmund Moeller.', sources: [S.wikiMonumento, S.correoMonumento] },
      { claim: 'Es la plaza principal de la ciudad.', sources: [S.wikiPlaza] },
    ],
  },
  'plazuela-el-recreo': {
    about: 'Plazuela junto a la Av. España, en el lado de El Recreo. Su pileta de mármol estuvo antes en la Plaza de Armas y la trajeron aquí en la década de 1930.',
    recognize: 'La pileta de piedra clara en el centro, con varios niveles.',
    seenIn: 'foto',
    facts: [
      { claim: 'La pileta de mármol estuvo en la Plaza de Armas y se trasladó a El Recreo en la década de 1930.', sources: [S.andinaLugares, S.wikiRecreo] },
    ],
  },
  'plazuela-iquitos': {
    about: 'Plazuela pequeña en una zona de muchas tiendas.',
    facts: [],
  },
  'paseo-peatonal-pizarro': {
    about: 'Tramo del Jr. Pizarro cerrado a los autos: se camina entre casonas antiguas, tiendas y cafés.',
    recognize: 'Una calle ancha de adoquines, sin autos, con casonas de balcones de madera a los dos lados y faroles negros.',
    seenIn: 'foto',
    facts: [],
  },

  // ── Iglesias ──
  'catedral-de-trujillo': {
    about: 'Es la iglesia principal de la ciudad. Se empezó a construir en 1647 y tuvo que rehacerse después del terremoto de 1759.',
    recognize: 'Fachada amarilla con detalles blancos y dos torres con cúpula, frente a la Plaza de Armas.',
    seenIn: 'foto',
    facts: [
      { claim: 'Su construcción empezó en 1647.', sources: [S.lpCatedral, S.wikiCatedral] },
      { claim: 'Se reconstruyó después del terremoto de 1759.', sources: [S.lpCatedral, S.wikiCatedral] },
    ],
  },
  'iglesia-la-merced': {
    about: 'Iglesia de la orden de La Merced. La iglesia que ves hoy es del siglo XVII.',
    recognize: 'Muro color terracota, portada blanca y torres con campanarios. Está frente a una plazuela.',
    seenIn: 'foto',
    facts: [
      { claim: 'La iglesia actual es del siglo XVII.', sources: [S.lpMerced, S.frMerced] },
    ],
  },
  'iglesia-san-agustin': {
    about: 'Una de las iglesias más antiguas del centro: viene de 1558. Por dentro guarda un altar mayor dorado.',
    recognize: 'Dos torres con cúpula y fachada clara con zócalo rojo.',
    seenIn: 'foto',
    facts: [
      { claim: 'La iglesia data de 1558.', sources: [S.lpAgustin, S.agustinos] },
      { claim: 'Tiene un altar mayor dorado.', sources: [S.lpAgustin, S.andinaIglesias] },
    ],
  },
  'iglesia-el-carmen': {
    about: 'Iglesia y monasterio de monjas carmelitas de clausura, del siglo XVIII. Dentro tiene una pinacoteca (sala de pinturas).',
    recognize: 'Fachada blanca con molduras rojas, dos torrecitas y una reja baja delante del atrio.',
    seenIn: 'foto',
    facts: [
      { claim: 'Es del siglo XVIII.', sources: [S.frCarmen, S.foCarmen] },
      { claim: 'Es un monasterio carmelita de clausura con pinacoteca.', sources: [S.frCarmen, S.foCarmen] },
    ],
  },
  'iglesia-san-francisco': {
    about: 'Iglesia de los franciscanos.',
    recognize: 'Fachada blanca con zócalo verde oscuro. Sobre la puerta de madera hay una estatua en un nicho, y delante tiene un atrio con árboles y jardines; la torre asoma detrás de las copas.',
    seenIn: 'foto',
    facts: [],
  },
  'iglesia-santo-domingo': {
    about: 'Iglesia de los dominicos.',
    recognize: 'Fachada amarilla con remate curvo, una ventana redonda y una torre pequeña; delante, un jardín con rejas.',
    seenIn: 'foto',
    facts: [],
  },
  'iglesia-santa-clara': {
    about: 'Iglesia del monasterio de las clarisas.',
    recognize: 'Muros blancos con bordes rojos y una torre alta.',
    seenIn: 'foto',
    facts: [],
  },
  'iglesia-de-belen': {
    about: 'Iglesia y monasterio de Belén, junto al Hospital Belén.',
    recognize: 'Fachada blanca con bordes rojo oscuro, dos torres y una cúpula detrás. Delante tiene una cruz y una reja blanca baja.',
    seenIn: 'foto',
    facts: [],
  },
  'iglesia-santa-ana': {
    about: 'Iglesia católica del Centro Histórico.',
    recognize: 'Fachada amarilla entre dos torres, con columnas blancas y una puerta de madera en arco. En lo alto tiene una ventana redonda y a los costados, árboles grandes.',
    seenIn: 'foto',
    facts: [],
  },
  'iglesia-san-lorenzo': {
    about: 'Iglesia católica del Centro Histórico.',
    recognize: 'Fachada color ocre con una portada muy adornada.',
    seenIn: 'foto',
    facts: [],
  },

  // ── Gobierno y servicios ──
  'municipalidad': {
    about: 'Sede de la Municipalidad Provincial de Trujillo, frente a la Plaza de Armas.',
    recognize: 'Edificio celeste y blanco con balcones, en el lado de la plaza que da a Pizarro.',
    seenIn: 'foto',
    facts: [],
  },
  'casa-de-gobierno': {
    about: 'Sede del Gobierno Regional La Libertad, cerca de la Plaza de Armas.',
    recognize: 'Fachada roja con una portada blanca muy adornada y balcones de madera verde a los costados.',
    seenIn: 'street-view',
    facts: [],
  },
  'corte-superior': {
    about: 'Sede de la Corte Superior de Justicia de La Libertad.',
    recognize: 'Un letrero blanco con su nombre sobre una reja gris de metal.',
    seenIn: 'street-view',
    facts: [],
  },
  'sunat': {
    about: 'Oficina de la SUNAT, donde se hacen trámites de impuestos.',
    recognize: 'Edificio moderno de vidrio, distinto de las casonas que lo rodean.',
    seenIn: 'street-view',
    facts: [],
  },
  'serpost': {
    about: 'Oficina de correos de Serpost.',
    recognize: 'Edificio azul y blanco con ventanales grandes y el letrero de Serpost en lo alto.',
    seenIn: 'street-view',
    facts: [],
  },
  'hospital-belen': {
    about: 'Hospital público del centro, junto a la Iglesia de Belén.',
    recognize: 'Edificio celeste con las letras "Hospital Belén" en lo alto de la entrada.',
    seenIn: 'street-view',
    facts: [],
  },
  'hidrandina': {
    about: 'Oficina de Hidrandina, la empresa de electricidad.',
    recognize: 'Fachada azul intenso con el logo de Hidrandina y rejas blancas en las ventanas.',
    seenIn: 'street-view',
    facts: [],
  },

  // ── Educación ──
  'paraninfo-unt': {
    about: 'Local histórico de la Universidad Nacional de Trujillo. La universidad fue fundada por Simón Bolívar en 1824.',
    recognize: 'Edificio amarillo con una portada blanca y roja (como de iglesia) y la puerta verde; detrás asoma una cúpula roja. Delante tiene una reja oscura baja.',
    seenIn: 'foto',
    facts: [
      { claim: 'La Universidad Nacional de Trujillo fue fundada en 1824 por Simón Bolívar.', sources: [S.peruanoUnt, S.expresoUnt] },
    ],
  },
  'colegio-interamericano': {
    about: 'Colegio del Centro Histórico.',
    recognize: 'Un muro largo celeste con columnas blancas.',
    seenIn: 'street-view',
    facts: [],
  },
  'colegio-santa-rosa': {
    about: 'Colegio del Centro Histórico.',
    recognize: 'Fachada rosada con zócalo gris oscuro.',
    seenIn: 'street-view',
    facts: [],
  },
  'colegio-marcial-acharan': {
    about: 'Colegio del Centro Histórico.',
    recognize: 'Edificio rojo de varios pisos con franjas verticales blancas.',
    seenIn: 'street-view',
    facts: [],
  },
  'colegio-seminario': {
    about: 'Colegio del Seminario San Carlos y San Marcelo. El seminario fue creado en 1625 por el obispo Carlos Marcelo Corne.',
    recognize: 'Fachada celeste con ventanas blancas enrejadas.',
    seenIn: 'street-view',
    facts: [
      { claim: 'El seminario fue creado en 1625 por el obispo Carlos Marcelo Corne.', sources: [S.aciSeminario, S.pucpSeminario] },
    ],
  },
  'colegio-raimondi': {
    about: 'Colegio del Centro Histórico.',
    recognize: 'Muro celeste con rejas negras.',
    seenIn: 'street-view',
    facts: [],
  },

  // ── Casonas y cultura ──
  'casa-urquiaga': {
    about: 'Casona que hoy pertenece al Banco Central de Reserva y se puede visitar. Guarda un escritorio que usó Simón Bolívar.',
    recognize: 'Fachada azul con rejas blancas en las ventanas, frente a la Plaza de Armas.',
    seenIn: 'foto',
    facts: [
      { claim: 'Guarda un escritorio que usó Simón Bolívar.', sources: [S.lpUrquiaga, S.frUrquiaga] },
      { claim: 'Pertenece al Banco Central de Reserva y se puede visitar.', sources: [S.lpUrquiaga, S.foUrquiaga] },
    ],
  },
  'palacio-iturregui': {
    about: 'Casona del siglo XIX que hoy es la sede del Club Central.',
    recognize: 'Edificio gris oscuro con molduras blancas, en la esquina de Pizarro y Junín.',
    seenIn: 'foto',
    facts: [
      { claim: 'Es del siglo XIX.', sources: [S.frIturregui, S.lpIturregui] },
      { claim: 'Hoy es la sede del Club Central.', sources: [S.frIturregui, S.foNorte] },
    ],
  },
  'casa-de-la-emancipacion': {
    about: 'En esta casa se preparó la independencia de Trujillo, proclamada el 29 de diciembre de 1820. Hoy es un centro cultural de la Fundación BBVA.',
    recognize: 'Casona amarilla de esquina con zócalo rojo, ventanas con rejas blancas que terminan en punta y una portada blanca con un remate en triángulo.',
    seenIn: 'foto',
    facts: [
      { claim: 'La independencia de Trujillo se proclamó el 29 de diciembre de 1820.', sources: [S.wikiIndependencia, S.peruanoIndependencia] },
      { claim: 'La independencia se preparó en esta casa.', sources: [S.historyHitEmancipacion, S.lpEmancipacion] },
      { claim: 'Hoy es un centro cultural de la Fundación BBVA.', sources: [S.bbvaEmancipacion, S.historyHitEmancipacion] },
    ],
  },
  'casa-ganoza-chopitea': {
    about: 'Casona conocida por su portada con dos leones.',
    recognize: 'La portada con dos leones en lo alto y un balcón de madera oscura.',
    seenIn: 'foto',
    facts: [
      { claim: 'Su portada tiene dos leones.', sources: [S.michelinGanoza] },
    ],
  },
  'museo-del-juguete': {
    about: 'Museo con juguetes de muchas épocas, incluso del Perú antiguo. Lo fundó el pintor Gerardo Chávez en 2001.',
    facts: [
      { claim: 'Lo fundó el pintor Gerardo Chávez.', sources: [S.atlasJuguete, S.andinaChavez] },
      { claim: 'Abrió en 2001.', sources: [S.atlasJuguete, S.rppJuguete] },
      { claim: 'Tiene juguetes de muchas épocas, también prehispánicos.', sources: [S.atlasJuguete] },
    ],
  },
  'teatro-municipal': {
    about: 'Teatro de la Municipalidad.',
    recognize: 'Fachada blanca con un gran arco en lo alto y balcones.',
    seenIn: 'foto',
    facts: [],
  },
  'teatro-san-juan': {
    about: 'Teatro del centro.',
    recognize: 'Fachada rosada con tres puertas enrejadas y gradas en la entrada.',
    seenIn: 'street-view',
    facts: [],
  },
  'coliseo-inca': {
    about: 'Coliseo para deportes y eventos.',
    facts: [],
  },
  'club-libertad': {
    about: 'Club social y deportivo.',
    facts: [],
  },
  'hotel-costa-del-sol': {
    about: 'Hotel en una casona, cerca de la Plaza de Armas.',
    recognize: 'Fachada roja con portada blanca adornada y un balcón de madera oscura en la esquina.',
    seenIn: 'street-view',
    facts: [],
  },

  // ── Comercio ──
  'mercado-central': {
    about: 'Mercado de abastos del centro.',
    recognize: 'Un frente largo con muchas tiendas y las letras "Mercado Central" en lo alto.',
    seenIn: 'street-view',
    facts: [],
  },
  'galerias-minchola': {
    about: 'Galería comercial con entrada por el Jr. Bolívar y otra por el Jr. Junín.',
    recognize: 'El letrero "Galerías Minchola" sobre la entrada de tiendas.',
    seenIn: 'street-view',
    facts: [],
  },
  'zarzar': {
    about: 'Galería comercial.',
    facts: [],
  },
  'portal-f': {
    about: 'Galería comercial.',
    recognize: 'Pared roja con el logo "Portal F Pizarro" y una ventana blanca con reja.',
    seenIn: 'street-view',
    facts: [],
  },
  'metro-pizarro': {
    about: 'Supermercado.',
    facts: [],
  },
  'cineplanet': {
    about: 'Cine con varias salas.',
    recognize: 'Frente azul oscuro con el letrero de Cineplanet.',
    seenIn: 'street-view',
    facts: [],
  },

  // ── Bancos ──
  'banco-de-la-nacion': {
    about: 'Agencia del Banco de la Nación, el banco del Estado.',
    recognize: 'Edificio moderno gris con el logo rojo del banco.',
    seenIn: 'street-view',
    facts: [],
  },
  'bcp': {
    about: 'Agencia del BCP (Banco de Crédito del Perú).',
    recognize: 'Fachada gris con un marco blanco en la entrada y las letras BCP en la pared.',
    seenIn: 'street-view',
    facts: [],
  },
  'bbva': {
    about: 'Agencia del banco BBVA.',
    facts: [],
  },
  'interbank': {
    about: 'Agencia de Interbank.',
    recognize: 'Fachada blanca y lisa con vidrieras grandes.',
    seenIn: 'street-view',
    facts: [],
  },

  // ── Puntos de referencia (fuera de las preguntas) ──
  'estadio-mansiche': {
    about: 'El estadio de fútbol de la ciudad, junto a la Av. Mansiche y fuera de la muralla. Se inauguró en 1946.',
    recognize: 'Sus tribunas rodean una cancha con pista atlética.',
    seenIn: 'foto',
    facts: [
      { claim: 'Se inauguró en 1946.', sources: [S.wikiEstadio, S.sportsdbEstadio] },
    ],
  },
  'coliseo-gran-chimu': {
    about: 'Coliseo deportivo fuera de la muralla.',
    facts: [],
  },
  'piscina-olimpica': {
    about: 'Piscina olímpica fuera de la muralla.',
    facts: [],
  },
  'universidad-nacional-de-trujillo': {
    about: 'Ciudad universitaria de la Universidad Nacional de Trujillo, fuera de la muralla. La universidad fue fundada por Simón Bolívar en 1824.',
    recognize: 'Edificios rojos y blancos.',
    seenIn: 'foto',
    facts: [
      { claim: 'La Universidad Nacional de Trujillo fue fundada en 1824 por Simón Bolívar.', sources: [S.peruanoUnt, S.expresoUnt] },
    ],
  },
  'baluarte-herrera': {
    about: 'Uno de los pocos restos de la muralla que siguen en pie: un baluarte, la parte en punta que sobresalía para defenderla.',
    facts: [
      { claim: 'El Baluarte Herrera es un resto de la muralla que sigue en pie.', sources: [S.andinaBaluarte] },
    ],
  },
  'muralla-av-espana': {
    about: 'La ciudad estuvo rodeada por una muralla, construida entre 1687 y 1690. Donde estaba, hoy pasa la Av. España.',
    facts: [
      { claim: 'La muralla se construyó entre 1687 y 1690.', sources: [S.wikiMuralla, S.andinaMuralla] },
      { claim: 'La Av. España sigue el trazo de la antigua muralla.', sources: [S.wikiMuralla] },
    ],
  },
  'portada-de-la-sierra': {
    about: 'Recuerda una de las puertas de la antigua muralla.',
    facts: [],
  },
  'apiat': {
    about: 'Centro comercial fuera de la muralla, útil para ubicarte al salir del centro.',
    facts: [],
  },
  'boulevard': {
    about: 'Centro comercial fuera de la muralla, útil para ubicarte al salir del centro.',
    facts: [],
  },
  'el-virrey': {
    about: 'Centro comercial fuera de la muralla, útil para ubicarte al salir del centro.',
    facts: [],
  },
  'zona-franca': {
    about: 'Centro comercial fuera de la muralla, útil para ubicarte al salir del centro.',
    facts: [],
  },
  'plaza-vea': {
    about: 'Supermercado fuera de la muralla, útil para ubicarte al salir del centro.',
    facts: [],
  },
  'bomberos': {
    about: 'Estación de bomberos, fuera de la muralla.',
    facts: [],
  },
}
