# Intramuros
Web responsive para memorizar el Centro Histórico de Trujillo (dentro del óvalo de la Av. España): orden de calles, cruces, sentidos de tránsito (flechas) y puntos de referencia.

## La usuaria
Camila, estudiante de Ingeniería de Sistemas e IA. No quiere programar; quiere entender la estructura y las herramientas. Su mentor (en otro chat) define el plan y los prompts; tú implementas.
- Explica siempre en español simple, un concepto a la vez, con el porqué.
- No encadenes términos técnicos sin definirlos.

## Stack
Vite, React, TypeScript, Tailwind CSS, Motion (animaciones), Zustand (estado + progreso en localStorage), dnd-kit (arrastrar y soltar), vite-plugin-pwa (app instalable), Vitest (pruebas). Publicación: GitHub + Vercel.
No instales librerías fuera de esta lista sin preguntar.

## Arquitectura (3 capas)
- src/data: datos del mapa como grafo (esquinas = nodos, cuadras = aristas con sentido).
- src/logic: motor de preguntas, rutas, progreso. Sin código visual.
- src/components y src/screens: interfaz.

## El mapa
- Referencia visual: referencia/mapa-centro.png (privada, no se publica).
- En esa imagen el NORTE apunta hacia ABAJO-DERECHA (ver brújula de la imagen).
- El mapa se dibuja como SVG propio generado desde los datos, NO usando la imagen.
- Debe poder ROTARSE: puntos de entrada (Av. Larco, Av. Perú, Av. Mansiche, etc.), "Norte arriba", "Como la imagen original" y giro libre. Los nombres de calles siempre legibles. "Izquierda/derecha" en los juegos son relativas a la perspectiva elegida.

## Fases
0 Preparación | 1 Datos del mapa | 2 Mapa interactivo + rotación + Explorar | 3 Motor de preguntas | 4 Juegos sobre el mapa + Taxista + Cambio de perspectiva | 5 Campaña, niveles, racha, progreso | 6 PWA + publicación

## Estado actual y reglas de datos
- Web: https://intramuros.vercel.app (se publica sola con cada push a main). Repo: github.com/camilamorenoq23/intramuros.
- Fases 0 y 1 listas (commit "Fase 1 cerrada"). AHORA: Fase 2. Paso A aprobado y publicado. Paso B (íconos propios, edificios y contexto de OSM, panel inferior, leyenda, tránsito animado; maqueta en `#maqueta`) entregado en commit local SIN push; esperar OK de Camila antes de publicar y seguir.
- Datos: 16 calles, 78 esquinas (x, y de la imagen + lat/lon de OSM), 141 cuadras, 39 lugares, 8 entradas, 18 dudas resueltas (ver src/data/DUDAS.md). Fase 2 agrega en geometry.ts: plazas, pasto, monumento, pileta, caminos y calzadas dobles (Av. España y Gamarra), todo de OSM.
- La imagen es un esquema: en el BORDE del óvalo manda OSM; en el CENTRO manda la imagen, salvo que Camila confirme otra cosa.
- Cada dato tiene `source`: `mapa`, `osm` o `confirmado-camila`. Para ubicar un lugar manda la posición de su ÍCONO en la imagen.
- En la imagen el norte apunta a 135° (abajo a la derecha).
- src/data/geometry.ts se GENERA con `npm run osm:geometry`; no editar a mano. Los datos crudos de OSM están en referencia/osm/ (privado).
- Pantalla "Verificar" = herramienta interna. El mapa nuevo (Explorar) está en src/logic/cityMap.ts + src/components/CityMap.tsx.
- Crédito obligatorio visible en el mapa: "© OpenStreetMap contributors".
- Pendiente para el final, no ahora: falsas alarmas conocidas de scripts/osm-compare.ts.

## Reglas de trabajo
- Muestra tu plan antes de cambios grandes.
- Un commit por tarea terminada, con mensaje en español.
- Código y nombres en inglés; textos de la interfaz y comentarios en español.
- Al terminar cada tarea: resumen en español (qué hiciste, qué archivos, cómo probarlo).
