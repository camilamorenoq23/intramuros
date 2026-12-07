import type { Landmark } from './types.ts'

// Lugares de referencia dentro del óvalo.
// x, y = posición del ÍCONO en la imagen (regla: manda el ícono, no el texto).
// streets = calles que rodean su manzana (calculadas con src/logic/blocks.ts), en el
// orden de su descripción: "horizontales · verticales" (ver src/logic/describe.ts). Las que cambiaron por calles nuevas
// de OSM (O2–O5) tienen fuente 'osm'. Las coordenadas reales se calculan en
// src/logic/blocks.ts (centro de su manzana).
// major: true = uno de los 8 lugares principales, que se ven con el mapa alejado.
// group: 'essential' = los 39 lugares esenciales (todos, por ahora).
export const landmarks: Landmark[] = [
  { id: 'colegio-interamericano', name: 'Colegio Interamericano', category: 'school', group: 'essential', streets: ['a-ugarte', 'bolognesi', 'independencia', 'san-martin'], x: 1295, y: 586, source: 'mapa' },
  { id: 'iglesia-santo-domingo', name: 'Iglesia Santo Domingo', category: 'church', group: 'essential', streets: ['a-ugarte', 'bolognesi', 'pizarro', 'independencia'], x: 1123, y: 739, major: true, source: 'mapa' },
  { id: 'serpost', name: 'Serpost', category: 'service', group: 'essential', streets: ['a-ugarte', 'bolognesi', 'pizarro', 'independencia'], x: 1203, y: 709, source: 'confirmado-camila' },
  { id: 'club-libertad', name: 'Club Libertad', category: 'sport', group: 'essential', streets: ['bolognesi', 'san-martin', 'av-espana'], x: 1507, y: 679, source: 'mapa' },
  { id: 'hospital-belen', name: 'Hospital Belén', category: 'health', group: 'essential', streets: ['bolognesi', 'd-de-almagro', 'ayacucho', 'bolivar'], x: 728, y: 872, source: 'mapa' },
  { id: 'bomberos', name: 'Bomberos', category: 'service', group: 'essential', streets: ['bolognesi', 'd-de-almagro', 'zepita', 'av-espana'], x: 1821, y: 858, source: 'mapa' },
  { id: 'boulevard', name: 'Boulevard', category: 'shop', group: 'essential', streets: ['d-de-almagro', 'orbegoso', 'grau', 'av-espana'], x: 251, y: 1095, source: 'mapa' },
  { id: 'fito-pan', name: 'Fito Pan', category: 'shop', group: 'essential', streets: ['d-de-almagro', 'orbegoso', 'ayacucho', 'bolivar'], x: 735, y: 1074, source: 'mapa' },
  { id: 'municipalidad', name: 'Municipalidad', category: 'government', group: 'essential', streets: ['d-de-almagro', 'orbegoso', 'bolivar', 'pizarro'], x: 925, y: 1063, major: true, source: 'mapa' },
  { id: 'plaza-de-armas', name: 'Plaza de Armas', category: 'square', group: 'essential', streets: ['d-de-almagro', 'orbegoso', 'pizarro', 'independencia'], x: 1127, y: 1165, major: true, source: 'mapa' },
  { id: 'hotel-costa-del-sol', name: 'Hotel Costa del Sol', category: 'service', group: 'essential', streets: ['d-de-almagro', 'orbegoso', 'independencia', 'san-martin'], x: 1283, y: 1263, source: 'mapa' },
  { id: 'banco-de-la-nacion', name: 'Banco de la Nación', category: 'service', group: 'essential', streets: ['d-de-almagro', 'orbegoso', 'san-martin', 'zepita'], x: 1514, y: 1116, source: 'mapa' },
  { id: 'colegio-santa-rosa', name: 'Colegio Santa Rosa', category: 'school', group: 'essential', streets: ['orbegoso', 'gamarra', 'grau', 'ayacucho'], x: 527, y: 1342, source: 'mapa' },
  { id: 'iglesia-san-agustin', name: 'Iglesia San Agustín', category: 'church', group: 'essential', streets: ['orbegoso', 'gamarra', 'ayacucho', 'bolivar'], x: 714, y: 1323, major: true, source: 'mapa' },
  { id: 'mercado-central', name: 'Mercado Central', category: 'shop', group: 'essential', streets: ['orbegoso', 'gamarra', 'ayacucho', 'bolivar'], x: 642, y: 1518, source: 'mapa' },
  { id: 'catedral-de-trujillo', name: 'Catedral de Trujillo', category: 'church', group: 'essential', streets: ['orbegoso', 'gamarra', 'pizarro', 'independencia'], x: 1179, y: 1332, major: true, source: 'mapa' },
  { id: 'sunat', name: 'SUNAT', category: 'government', group: 'essential', streets: ['orbegoso', 'gamarra', 'pizarro', 'independencia'], x: 1071, y: 1542, source: 'mapa' },
  { id: 'cineplanet', name: 'Cineplanet', category: 'culture', group: 'essential', streets: ['orbegoso', 'gamarra', 'san-martin', 'zepita'], x: 1569, y: 1374, source: 'mapa' },
  { id: 'plaza-vea', name: 'Plaza Vea', category: 'shop', group: 'essential', streets: ['orbegoso', 'gamarra', 'zepita', 'av-espana'], x: 1790, y: 1530, source: 'osm' },
  { id: 'el-virrey', name: 'El Virrey', category: 'shop', group: 'essential', streets: ['gamarra', 'junin', 'grau', 'av-espana'], x: 304, y: 1611, source: 'osm' },
  { id: 'inversiones-lima', name: 'Inversiones Lima', category: 'shop', group: 'essential', streets: ['gamarra', 'junin', 'grau', 'ayacucho'], x: 426, y: 1800, source: 'mapa' },
  { id: 'zarzar', name: 'Zarzar', category: 'shop', group: 'essential', streets: ['gamarra', 'junin', 'ayacucho', 'bolivar'], x: 753, y: 1681, source: 'mapa' },
  { id: 'portal-f', name: 'Portal F', category: 'shop', group: 'essential', streets: ['gamarra', 'junin', 'bolivar', 'pizarro'], x: 943, y: 1730, source: 'mapa' },
  { id: 'iglesia-san-francisco', name: 'Iglesia San Francisco', category: 'church', group: 'essential', streets: ['gamarra', 'junin', 'independencia', 'san-martin'], x: 1283, y: 1702, major: true, source: 'mapa' },
  { id: 'teatro-san-juan', name: 'Teatro San Juan', category: 'culture', group: 'essential', streets: ['gamarra', 'junin', 'independencia', 'san-martin'], x: 1283, y: 1814, source: 'mapa' },
  { id: 'colegio-seminario', name: 'Colegio Seminario', category: 'school', group: 'essential', streets: ['gamarra', 'junin', 'san-martin', 'zepita'], x: 1553, y: 1674, source: 'mapa' },
  { id: 'colegio-raimondi', name: 'Colegio Raimondi', category: 'school', group: 'essential', streets: ['gamarra', 'junin', 'zepita', 'av-espana'], x: 1705, y: 1695, source: 'osm' },
  { id: 'iglesia-san-lorenzo', name: 'Iglesia San Lorenzo', category: 'church', group: 'essential', streets: ['junin', 'colon', 'grau', 'ayacucho'], x: 530, y: 2044, major: true, source: 'osm' },
  { id: 'copy-ventas', name: 'Copy Ventas', category: 'shop', group: 'essential', streets: ['junin', 'colon', 'ayacucho', 'bolivar'], x: 711, y: 2044, source: 'mapa' },
  { id: 'metro-pizarro', name: 'Metro Pizarro', category: 'shop', group: 'essential', streets: ['junin', 'colon', 'bolivar', 'pizarro'], x: 949, y: 1932, source: 'mapa' },
  { id: 'teatro-municipal', name: 'Teatro Municipal', category: 'culture', group: 'essential', streets: ['junin', 'colon', 'bolivar', 'pizarro'], x: 834, y: 1985, source: 'mapa' },
  { id: 'walon', name: 'Walon', category: 'shop', group: 'essential', streets: ['junin', 'colon', 'bolivar', 'pizarro'], x: 949, y: 2051, source: 'mapa' },
  { id: 'museo-del-juguete', name: 'Museo del Juguete', category: 'culture', group: 'essential', streets: ['junin', 'colon', 'independencia', 'san-martin'], x: 1274, y: 1946, source: 'mapa' },
  { id: 'chifa-chung-heng', name: 'Chifa Chung Heng', category: 'shop', group: 'essential', streets: ['colon', 'estete', 'san-martin', 'av-espana'], x: 1588, y: 2176, source: 'osm' },
  { id: 'hidrandina', name: 'Hidrandina', category: 'service', group: 'essential', streets: ['colon', 'estete', 'san-martin', 'av-espana'], x: 1490, y: 2201, source: 'confirmado-camila' },
  { id: 'colegio-marcial-acharan', name: 'Colegio Marcial Acharán', category: 'school', group: 'essential', streets: ['colon', 'estete', 'pizarro', 'independencia'], x: 1081, y: 2155, source: 'mapa' },
  { id: 'coliseo-inca', name: 'Coliseo Inca', category: 'sport', group: 'essential', streets: ['colon', 'estete', 'pizarro', 'independencia'], x: 1175, y: 2277, source: 'mapa' },
  { id: 'tiendas-boris', name: 'Tiendas Boris', category: 'shop', group: 'essential', streets: ['estete', 'ayacucho', 'av-espana'], x: 572, y: 2358, source: 'mapa' },
  { id: 'plazuela-el-recreo', name: 'Plazuela El Recreo', category: 'square', group: 'essential', streets: ['estete', 'pizarro', 'av-espana'], x: 977, y: 2393, major: true, source: 'mapa' },
]
