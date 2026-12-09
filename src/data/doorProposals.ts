// PUERTAS PROPUESTAS (Fase 6, Paso B, punto 2): por qué calle se entra a los lugares del recorrido
// guiado que todavía no tienen la puerta confirmada (src/data/confirmedAddresses.ts) ni la calle en
// OSM (addr:street). Las usa SOLO el recorrido guiado, para llegar por la puerta y no por detrás;
// la ficha sigue mostrando solo lo confirmado o lo de OSM.
// Cómo se propuso cada una: nodos entrance=* de OSM (no hay ninguno en estos edificios), la
// dirección en fuentes publicadas, o el lado que da a una plaza (y lo que se ve en la foto).
// La lista para confirmar en la calle se genera con `node scripts/door-proposals.ts`
// → referencia/puertas-por-confirmar.md. Cuando Camila confirme una, pasa a confirmedAddresses.ts.
// `street` es el id de la calle de la app (src/data/streets.ts).

export interface DoorProposal {
  street: string
  /** Cómo se llegó a la propuesta. */
  how: 'fuentes' | 'plaza'
  /** El porqué, en palabras. */
  why: string
  /** Enlaces de las fuentes. */
  sources: string[]
  /** Lo que conviene mirar al confirmarla. */
  check?: string
}

export const doorProposals: Record<string, DoorProposal> = {
  'catedral-de-trujillo': {
    street: 'orbegoso',
    how: 'plaza',
    why: 'Su lado de Orbegoso es el que da a la Plaza de Armas, y su foto la muestra frente a la plaza. Dos guías la ubican en Jr. Orbegoso 451.',
    sources: [
      'https://kupi.com/en-ae/explore/peru/trujillo/trujillo-cathedral-basilica',
      'https://www.kupibilet.ru/gid/peru/trukhilo/kafedralnyi-sobor-bazilika-trukhilo',
    ],
    check: 'Hoy el paseo llegaba por Gamarra, su parte trasera. Andina la ubica en "la cuadra 5 de Bolívar", que parece un error.',
  },
  'iglesia-la-merced': {
    street: 'pizarro',
    how: 'fuentes',
    why: 'Jr. Pizarro 550, con su puerta hacia la plazuela de Pizarro (Trip.com y el registro de SUNAT del Templo La Merced).',
    sources: [
      'https://uk.trip.com/travel-guide/attraction/trujillo/iglesia-la-merced-23513888/',
      'https://tramitesperu.com/empresas/templo-la-merced-20397440070/',
    ],
    check: 'Hoy el paseo llegaba por Bolívar.',
  },
  'casa-urquiaga': {
    street: 'pizarro',
    how: 'fuentes',
    why: 'Jr. Pizarro 446 (Frommers y Lonely Planet).',
    sources: [
      'https://www.frommers.com/destinations/trujillo-peru/attractions/casa-urquiaga-casa-calonge',
      'https://www.lonelyplanet.com/points-of-interest/casa-de-urquiaga/466752',
    ],
  },
  'palacio-iturregui': {
    street: 'pizarro',
    how: 'fuentes',
    why: 'Jr. Pizarro 688 (trujillodelperu.com y Lonely Planet).',
    sources: ['https://trujillodelperu.com/?p=381', 'https://www.lonelyplanet.fr/poi/perou-cotenordperoucg-palacio-iturregui'],
  },
  'teatro-municipal': {
    street: 'bolivar',
    how: 'fuentes',
    why: 'Jr. Bolívar 753 (un artículo de la revista Devenir de la UNI y un expediente de la revista Constructivo).',
    sources: [
      'https://revistas.uni.edu.pe/index.php/devenir/article/download/987/1873/11184',
      'https://plataforma.constructivo.com/revistas/rc106/docs/CONSTRUCTIVO%20106_118.pdf',
    ],
  },
  'paraninfo-unt': {
    street: 'independencia',
    how: 'fuentes',
    why: 'El local central de la UNT es "Jr. Independencia 389 – Diego de Almagro 344" (documentos de la UNT y gob.pe).',
    sources: ['https://www.gob.pe/unitru', 'https://transparencia.unitru.edu.pe/POI%20UNT/CONSITENCIA%20POI%202025/RCU%20N°%20422%202025%20UNT%20ANEXOS.pdf'],
    check: 'El local tiene puertas a las dos calles: ¿el Paraninfo se abre por Independencia o por D. de Almagro?',
  },
  'iglesia-el-carmen': {
    street: 'colon',
    how: 'fuentes',
    why: 'Andina la ubica en Jr. Colón 744, en la esquina con Bolívar.',
    sources: ['https://andina.pe/ingles/noticia-papa-francisco-oportunidad-para-visitar-las-iglesias-de-ciudad-trujillo-696626.aspx'],
    check: 'Minube y Wanderlog dicen Jr. Bolívar: ¿la puerta de la iglesia da a Colón o a Bolívar?',
  },
  'iglesia-santa-clara': {
    street: 'junin',
    how: 'fuentes',
    why: 'Está en la esquina de Independencia y Junín; una guía da Jr. Junín 449.',
    sources: ['https://en.wikipedia.org/wiki/Historic_Centre_of_Trujillo'],
    check: 'Una sola fuente para Junín: ¿la puerta da a Junín o a Independencia?',
  },
  'iglesia-de-belen': {
    street: 'd-de-almagro',
    how: 'fuentes',
    why: 'Está en la esquina de D. de Almagro y Ayacucho (La República); Expedia da Jr. Diego de Almagro 586.',
    sources: ['https://larepublica.pe/sociedad/2021/03/26/trujillo-delincuentes-roban-objetos-religiosos-por-mas-de-10000-soles-lrnd'],
    check: '¿La puerta da a D. de Almagro o a Ayacucho?',
  },
  'casa-ganoza-chopitea': {
    street: 'independencia',
    how: 'fuentes',
    why: 'Jr. Independencia 630 (ViaMichelin); es la casa de la portada con dos leones.',
    sources: ['https://www.viamichelin.ie/maps/tourist-attractions/poi/trujillo-_-40d27aba7193'],
    check: 'Una sola fuente.',
  },
}
