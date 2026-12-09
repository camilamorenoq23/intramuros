# Intramuros
Web responsive para memorizar el Centro Histórico de Trujillo (dentro del óvalo de la Av. España): orden de calles, cruces, sentidos de tránsito (flechas) y puntos de referencia.

## App pública (reglas desde el cierre de la Fase 2)
Intramuros es PÚBLICA: Camila compartirá el link para que otras personas aprendan.
- Ningún texto de la interfaz menciona "mi imagen", "tu imagen" ni a Camila. La imagen de referencia es privada y solo sirve para verificar.
- Perspectivas (Paso F): "Norte arriba", las 8 entradas y el giro libre. NO existe "Vista clásica" (los enlaces viejos `clasica`/`imagen` llevan a "Norte arriba"). Primera visita: "Norte arriba"; después, la última elegida. La brújula vuelve a "Norte arriba".
- Ningún texto de la interfaz usa arriba, abajo, izquierda o derecha sin decir desde qué entrada. Para sentidos y orden se usan los lados del óvalo, que no cambian al girar: las calles verticales van "hacia el lado de Larco" o "hacia el lado de El Recreo"; las horizontales, "hacia el lado de Moche" o "hacia el lado de Mansiche".
- "Verificar" es herramienta interna: sin botón en la portada, solo escribiendo `#verificar`.
- El progreso de cada persona se guarda en SU navegador (localStorage), sin cuentas, en un formato con número de versión (`version`) para poder migrarlo a cuentas en el futuro.
- Textos neutros, en "tú", comprensibles para alguien que nunca usó la app.
- (Los nombres internos de los datos, como `source: 'confirmado-camila'`, no se ven en la interfaz y se quedan.)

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
- Debe poder ROTARSE: puntos de entrada (Av. Larco, Av. Perú, Av. Mansiche, etc.), "Norte arriba" y giro libre. Los nombres de calles siempre legibles. "Izquierda/derecha" en los juegos son relativas a la perspectiva elegida.
- Las 8 entradas son "portadas de la muralla" (Fase 4, Paso 1): una marca de portada sobre la Av. España donde llega la avenida y su nombre por fuera del óvalo, en la línea de la avenida (src/logic/portals.ts). Sin flechas sueltas. Los mapas de las preguntas encuadran el óvalo con sus 8 portadas (resaltan las que menciona la pregunta). En Explorar, una portada fuera de la pantalla tiene un letrero en el borde en su dirección REAL.
- Accesos a la Av. España (Fase 4, Paso 2): vías que llegan a la Av. España sin ser portadas (Jr. Atahualpa, Jr. Francisco de Zela, Av. José María Eguren, Av. Juan Pablo II, Av. 28 de Julio, Av. 29 de Diciembre). Marca chica (círculo con punto), nombre más suave; se generan desde OSM con `npm run osm:accesses` (src/data/accesses.ts, no editar a mano). Están en Explorar y en el selector de perspectiva (grupo aparte); no en los mapas de las preguntas.
- Lugares y puntos de referencia (Fase 4, Paso 3): la lista la decide Camila (dentro de scripts/osm-places.ts); posición y forma salen de OSM con `npm run osm:places` (genera src/data/landmarks.ts y src/data/referencePoints.ts, no editar a mano; dudas en referencia/lugares-dudas.md). Los LUGARES entran a las preguntas; los PUNTOS DE REFERENCIA (estadio, centros comerciales, bomberos, restos de la muralla) no: van en su capa "Puntos de referencia" (visible por defecto, se oculta sola en Practicar difícil, siempre visible en Aprende). Los restos de la muralla llevan marca de baluarte (pentágono), distinta del arco de las portadas. El Paseo Peatonal Pizarro no tiene ícono: su nombre va sobre los adoquines.

## Fases
0 Preparación | 1 Datos del mapa | 2 Mapa interactivo + rotación + Explorar | 3 Motor de preguntas | 4 Identidad, accesos, lugares y Aprender | 5 Fichas de lugares (foto y descripción) | 6 Publicar y compartir (PWA, "Acerca de", vista previa del link) | 7 Taxista y campaña
Fases 0 a 3 cerradas. Se trabajan en orden: 4 → 5 → 6 → 7.
- Alcance de la Fase 5 (fichas): cada lugar y punto de referencia ya tiene campos opcionales `description`, `photo` {url, author, license, source} y `wikidata` / `commons` (src/data/types.ts, PlaceCard). Fotos SOLO de Wikimedia Commons (licencia abierta, con el crédito del autor), nunca de Google Maps. Descripciones con palabras propias, no copiadas de Wikipedia. Las etiquetas `wikidata` / `wikimedia_commons` de OSM se guardan al generar (`npm run osm:places`).

## Identidad visual (Fase 4)
- Estilo oficial: dirección A "Ciudad amurallada". Colores en src/components/identity/theme.ts y en src/index.css (@theme); una prueba revisa que coincidan y que el contraste sea accesible.
- Tipografías gratuitas guardadas en src/assets/fonts (licencia SIL OFL): Cinzel solo para el logotipo y los títulos grandes; Atkinson Hyperlegible para todo lo demás.
- Mayúsculas solo en el logotipo y los títulos grandes; títulos de paneles, instrucciones y preguntas con mayúscula solo al inicio.
- Las propuestas B "Casonas" y C "Chan Chan" quedaron en el historial de Git (commit 0d05780).

## Estado actual y reglas de datos
- Web: https://intramuros.vercel.app (se publica sola con cada push a main). Repo: github.com/camilamorenoq23/intramuros.
- Fases 0, 1 y 2 cerradas (Fase 2 = pantalla Explorar, `#explorar`). Fase 3 cerrada (ronda de verdad: `#practicar`, 8 tipos de preguntas, intentos guardados en `intramuros-progreso`, hoy versión 2). Fase 4: hechas las portadas (8 entradas) y elegida la identidad A "Ciudad amurallada". AHORA, segunda parte de la Fase 4, un commit por paso y SIN push: Paso 1 identidad A en toda la app (hecho); Paso 2 accesos a la Av. España (hecho); Paso 3 lugares definitivos (hecho); Paso 4 construir "Aprender" (hecho).
- Aprender (Fase 4, Paso 4): `#aprender` (lista) y `#aprender/1` a `#aprender/7`. Lecciones en src/logic/lessons.ts (texto, mapa y 3 preguntas con FILTRO POR TEMA sobre los generadores de Practicar); lessons.test.ts comprueba los textos contra los datos. Pantallas: LearnMenuScreen y LessonScreen. El progreso pasó a la versión 2 (`intramuros-progreso`: intentos + `lessons`; lo guardado en la versión 1 se migra solo). La portada tiene 3 caminos (Aprende, Explora, Practica); en la primera visita, Aprende lleva "Empieza aquí".
- Datos: 16 calles, 78 esquinas (x, y de la imagen + lat/lon de OSM), 141 cuadras, 46 lugares (lista de Camila, Fase 4 Paso 3; todos del grupo "esenciales"), 12 puntos de referencia, 8 entradas (portadas), 6 accesos a la Av. España, 18 dudas resueltas (ver src/data/DUDAS.md). Fase 2 agrega en geometry.ts: plazas, pasto, monumento, pileta, caminos y calzadas dobles (Av. España y Gamarra), todo de OSM.
- La imagen es un esquema: en el BORDE del óvalo manda OSM; en el CENTRO manda la imagen, salvo que Camila confirme otra cosa.
- Cada dato tiene `source`: `mapa`, `osm` o `confirmado-camila`. Para ubicar un lugar manda OSM (desde la Fase 4, Paso 3); su x, y en la imagen se calcula solo para comparar.
- En la imagen el norte apunta a 135° (abajo a la derecha).
- src/data/geometry.ts se GENERA con `npm run osm:geometry`; no editar a mano. Los datos crudos de OSM están en referencia/osm/ (privado).
- Pantalla "Verificar" = herramienta interna. Explorar: src/screens/ExploreScreen.tsx (estado), src/components/MapCanvas.tsx (gestos; fondo en metros en BaseMap.tsx, nombres/flechas/íconos en mapOverlay.tsx) y la lógica en src/logic (cityMap, explore, exploreLayout, perspective, portals, search, hitTest, mapView, settingsStore). Preferencias guardadas con Zustand en localStorage (`intramuros-explorar`).
- Crédito obligatorio visible en el mapa: "© OpenStreetMap contributors".
- Pendiente para el final, no ahora: falsas alarmas conocidas de scripts/osm-compare.ts.
- Ideas aprobadas para fases futuras (no hacerlas antes):
  - Fase 7: "Vista previa del Taxista": un autito recorre la ruta respetando los sentidos, con una flecha de giro en cada esquina.
  - Fase 7: "Mapa de calor de progreso": calles y lugares pintados de claro a intenso según cuánto los domina cada persona.

## Reglas de trabajo
- Muestra tu plan antes de cambios grandes.
- Un commit por tarea terminada, con mensaje en español.
- Código y nombres en inglés; textos de la interfaz y comentarios en español.
- Al terminar cada tarea: resumen en español (qué hiciste, qué archivos, cómo probarlo).
