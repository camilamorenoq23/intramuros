# Intramuros

Web responsive para memorizar el Centro Histórico de Trujillo (dentro del óvalo de la Av. España): orden de calles, cruces, sentidos de tránsito y puntos de referencia.

## Comandos

- `npm run dev`: abre la app en modo desarrollo.
- `npm test`: corre las pruebas.
- `npm run build`: genera la versión para publicar.
- `npm run osm:compare`: compara los datos del mapa con OpenStreetMap (necesita `referencia/osm/overpass.json`, que no se publica).
- `npm run osm:geometry`: vuelve a generar las coordenadas reales (`src/data/intersections.ts`, `entries.ts` y `geometry.ts`) desde los datos de OpenStreetMap descargados (incluye plazas, pasto, caminos y calzadas dobles si existe `referencia/osm/areas.json`, y edificios y calles de afuera si existe `referencia/osm/buildings.json`; consultas en `scripts/osm-query-areas.overpassql` y `scripts/osm-query-buildings.overpassql`).
- `npm run capture:mapa`: con la app corriendo (`npm run dev`), guarda capturas de la pantalla Explorar a 390 y 1280 px en `referencia/maqueta/` (calle, lugar y esquina seleccionados, modo fantasma y dos perspectivas: Norte arriba y Av. El Ejército; usa Microsoft Edge).
- `npm run osm:candidates`: busca en OpenStreetMap lugares históricos, museos e iglesias dentro del óvalo y los lista en `referencia/lugares-candidatos.md` (privado). No cambia la app.
- Practicar: `#practicar` abre el menú; `#practicar/<tipo o mezcla>/<nivel>/<número>` abre una ronda directa (por ejemplo `#practicar/escalera/medio/11`). Niveles: `facil`, `medio`, `dificil`, `mezcla`.
- Enlaces directos a Explorar: `#explorar/calle/pizarro`, `#explorar/lugar/catedral-de-trujillo`, `#explorar/esquina/junin-pizarro`, `#explorar/entrada/av-peru`, `#explorar/perspectiva/norte` (o el id de una entrada, como `av-el-ejercito`) y `#explorar/fantasma`.

## Créditos

- Datos de verificación: © OpenStreetMap contributors (ODbL).
- Las coordenadas reales (latitud/longitud de cada esquina, forma de la Av. España y sus dos calzadas, plazas, parques, pasto, caminos, calzadas de Gamarra, formas de los edificios, calles de afuera del óvalo, Estadio Mansiche, Coliseo Gran Chimú y terreno de la UNT) provienen de OpenStreetMap: © OpenStreetMap contributors, bajo la licencia ODbL (https://www.openstreetmap.org/copyright).

