# Intramuros
Web responsive para memorizar el Centro Histórico de Trujillo (dentro del óvalo de la Av. España): orden de calles, cruces, sentidos de tránsito (flechas) y puntos de referencia.

## App pública (reglas desde el cierre de la Fase 2)
Intramuros es PÚBLICA: Camila compartirá el link para que otras personas aprendan.
- Ningún texto de la interfaz menciona "mi imagen", "tu imagen" ni a Camila. La imagen de referencia es privada y solo sirve para verificar.
- Perspectivas (Paso F): "Norte arriba", las portadas (entradas y salidas), los accesos y el giro libre. NO existe "Vista clásica" (los enlaces viejos `clasica`/`imagen` llevan a "Norte arriba"). Primera visita: "Norte arriba"; después, la última elegida. La brújula vuelve a "Norte arriba".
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
Vite, React, TypeScript, Tailwind CSS, Zustand (estado + progreso en localStorage), dnd-kit (arrastrar y soltar), vite-plugin-pwa (app instalable), Vitest (pruebas). Publicación: GitHub + Vercel.
No instales librerías fuera de esta lista sin preguntar. Las animaciones se hacen con CSS y SVG (sin librerías; Motion salió del stack en los Ajustes 2, Paso 7) y siempre respetan "reducir movimiento".

## Arquitectura (3 capas)
- src/data: datos del mapa como grafo (esquinas = nodos, cuadras = aristas con sentido).
- src/logic: motor de preguntas, rutas, progreso. Sin código visual.
- src/components y src/screens: interfaz.

## El mapa
- Referencia visual: referencia/mapa-centro.png (privada, no se publica).
- En esa imagen el NORTE apunta hacia ABAJO-DERECHA (ver brújula de la imagen).
- El mapa se dibuja como SVG propio generado desde los datos, NO usando la imagen.
- Debe poder ROTARSE: puntos de entrada (Av. Larco, Av. Perú, Av. Mansiche, etc.), "Norte arriba" y giro libre. Los nombres de calles siempre legibles. "Izquierda/derecha" en los juegos son relativas a la perspectiva elegida.
- Portadas de la muralla (Fase 4, Ajustes, Paso 1): una PORTADA es una avenida que cruza la Av. España y sigue de frente como calle interior. Su tipo sale de los datos (src/logic/portalType.ts: la primera cuadra de la calle interior): ENTRADA (los autos entran; señal verde con flecha hacia dentro), SALIDA (los autos salen; señal almagre con flecha hacia fuera; a pie sí se entra), DOBLE (primera cuadra de doble sentido) o PEATONAL. Hoy son 14: 7 entradas (Larco, El Ejército, Perú, Jr. Francisco de Zela, Calle Huayna Cápac, Calle Salaverry, Calle Agricultura), 6 salidas (Mansiche, Miraflores, Jr. Unión, Jr. Atahualpa, Av. Pedro Muñiz, Calle Túpac Yupanqui) y 1 doble (Vera Enríquez). Las 4 calles nuevas y que la Av. Moche es acceso los confirmó Camila en el terreno (Ajustes 2, Paso 1); en cada lado del óvalo las entradas y las salidas se turnan (excepciones que no cuentan: Gamarra y Junín de doble sentido del lado de Mansiche, Pizarro peatonal del lado de El Recreo). Están en src/data/entries.ts; la tabla que justifica cada una se genera con `node scripts/osm-portals.ts` (referencia/portadas-tabla.md). Marca de portada sobre la Av. España, su señal pegada por fuera y el nombre por fuera del óvalo, en la línea de la avenida (src/logic/portals.ts). En Explorar, una portada fuera de la pantalla tiene un letrero en el borde en su dirección REAL.
- Accesos a la Av. España: vías que llegan EN T (no siguen de frente): Av. Moche, Av. José María Eguren, Av. Juan Pablo II, Av. 28 de Julio, Av. 29 de Diciembre. En el celular, con el óvalo completo, solo las portadas llevan nombre; los de los accesos aparecen al acercar (accessNamesVisible en src/logic/portals.ts). Marca chica (círculo con punto), nombre más suave; se generan desde OSM con `npm run osm:accesses` (src/data/accesses.ts, no editar a mano). Si un acceso comparte esquina con una portada, su marca se corre 80 m por su avenida.
- Mapas de preguntas y lecciones: encuadran el óvalo con todas las marcas, pero solo las portadas/accesos que menciona la pregunta (o la lección) llevan nombre; las demás se atenúan. En el selector de perspectiva hay 3 grupos: Entradas, Salidas, Accesos.
- Lugares y puntos de referencia (Fase 4, Paso 3): la lista la decide Camila (dentro de scripts/osm-places.ts); posición y forma salen de OSM con `npm run osm:places` (genera src/data/landmarks.ts y src/data/referencePoints.ts, no editar a mano; dudas en referencia/lugares-dudas.md). Los LUGARES entran a las preguntas; los PUNTOS DE REFERENCIA (estadio, centros comerciales, bomberos, restos de la muralla) no: van en su capa "Puntos de referencia" (visible por defecto, se oculta sola en Practicar difícil, siempre visible en Aprende). Los restos de la muralla llevan marca de baluarte (pentágono), distinta del arco de las portadas. El Paseo Peatonal Pizarro no tiene ícono: su nombre va sobre los adoquines.
- Formas reales (Ajustes, Paso 3): cada lugar y punto de referencia usa su polígono de OSM si existe (o el edificio que contiene su punto). El Estadio Mansiche en OSM es solo un punto: su forma es el contorno de sus tribunas y su pista (opción `union` en scripts/osm-places.ts). `npm run osm:places` también escribe referencia/formas-reporte.md (compara cada forma con la última versión publicada).

## Fases
0 Preparación | 1 Datos del mapa | 2 Mapa interactivo + rotación + Explorar | 3 Motor de preguntas | 4 Identidad, accesos, lugares, Aprender y ajustes finales | 5 Fichas de lugares (foto y descripción) | 6 Recorrido guiado con personaje | 7 Publicar y compartir (PWA, "Acerca de", vista previa del link) | 8 Taxista y campaña
Fases 0 a 3 cerradas. Se trabajan en orden: 4 → 5 → 6 → 7 → 8.
- Estructura final (mapa del sitio, caminos de primera visita y de regreso, y 3 propuestas para el recorrido guiado de la Fase 6): referencia/estructura-final.md (privado). Recomendada: "Un paseo desde tu lugar" con el Guardián de la muralla (personaje original).
- Alcance de la Fase 5 (fichas): cada lugar y punto de referencia ya tiene campos opcionales `description`, `photo` {url, author, license, source} y `wikidata` / `commons` (src/data/types.ts, PlaceCard). Fotos SOLO de Wikimedia Commons (licencia abierta, con el crédito del autor), nunca de Google Maps. Descripciones con palabras propias, no copiadas de Wikipedia. Las etiquetas `wikidata` / `wikimedia_commons` de OSM se guardan al generar (`npm run osm:places`).
- Modelo de ficha de la Fase 5 (Ajustes 2, Paso 7), de arriba hacia abajo: 1) foto (Wikimedia Commons, con el crédito del autor y la licencia); 2) nombre; 3) tipo (iglesia, museo…); 4) dirección, tomada de las etiquetas `addr:*` de OSM si existen (si no, la manzana: "Entre Gamarra y Junín…"); 5) descripción corta con palabras propias. Al empezar la Fase 5, `npm run osm:places` debe guardar también `addr:street` y `addr:housenumber`. (Ej.: el Teatro San Juan, Jr. Independencia 681, no tiene `addr:*` en OSM; su forma sí queda del lado de Independencia, verificado en los Ajustes 2.)

## Identidad visual (Fase 4)
- Estilo oficial: dirección A "Ciudad amurallada". Colores en src/components/identity/theme.ts y en src/index.css (@theme); una prueba revisa que coincidan y que el contraste sea accesible.
- Tipografías gratuitas guardadas en src/assets/fonts (licencia SIL OFL): Cinzel solo para el logotipo y los títulos grandes; Atkinson Hyperlegible para todo lo demás.
- Mayúsculas solo en el logotipo y los títulos grandes; títulos de paneles, instrucciones y preguntas con mayúscula solo al inicio.
- Las propuestas B "Casonas" y C "Chan Chan" quedaron en el historial de Git (commit 0d05780).

## Estado actual y reglas de datos
- Web: https://intramuros.vercel.app (se publica sola con cada push a main). Repo: github.com/camilamorenoq23/intramuros.
- Fases 0, 1 y 2 cerradas (Fase 2 = pantalla Explorar, `#explorar`). Fase 3 cerrada (ronda de verdad: `#practicar`, 8 tipos de preguntas, intentos guardados en `intramuros-progreso`, hoy versión 2). En el menú de Practicar (Ajustes 2, Paso 6), cada juego muestra tu mejor ronda completa (bestRounds) y "Probar 1 pregunta" muestra una pregunta real sin empezar la ronda (no se guarda). El mapa armado una sola vez para portada, Aprender y Practicar está en src/logic/appModel.ts. Fase 4: hechas las portadas y elegida la identidad A "Ciudad amurallada". AHORA, segunda parte de la Fase 4, un commit por paso y SIN push: Paso 1 identidad A en toda la app (hecho); Paso 2 accesos a la Av. España (hecho); Paso 3 lugares definitivos (hecho); Paso 4 construir "Aprender" (hecho). Publicado hasta a75b3b3. AHORA, "Ajustes finales" de la Fase 4 (un commit por paso, SIN push): Paso 1 portadas entradas/salidas/accesos; Paso 2 vista inicial y panel; Paso 3 formas reales; Paso 4 Practicar más claro; Paso 5 decisiones de lugares; Paso 6 documento referencia/estructura-final.md.
- Aprender (Fase 4, Paso 4): `#aprender` (lista) y `#aprender/1` a `#aprender/7`. La lista (Ajustes 2, Paso 5) es un camino a lo largo de la muralla: estaciones numeradas unidas por una línea, cada una con su miniatura (src/components/LessonThumb.tsx), tiempo estimado (lessonMinutes) y estado (pendiente / siguiente / completada con el mejor resultado); arriba, "Continuar". Lecciones en src/logic/lessons.ts (texto, mapa y 3 preguntas con FILTRO POR TEMA sobre los generadores de Practicar); lessons.test.ts comprueba los textos contra los datos. Pantallas: LearnMenuScreen y LessonScreen. El progreso pasó a la versión 2 (`intramuros-progreso`: intentos + `lessons`; lo guardado en la versión 1 se migra solo). La portada tiene 3 caminos, en este orden: Explorar, Aprender, Practicar; en la primera visita, Aprender lleva "Empieza aquí". Su óvalo (src/components/identity/HomeOval.tsx) se mueve solo con CSS/SVG (clases home-* en src/index.css): al cargar, la muralla se dibuja y las portadas aparecen a su paso; al pasar el cursor o enfocar un camino, Explorar ilumina las calles, Aprender hace brillar la muralla y Practicar deja caer un pin. Respeta "reducir movimiento". Los mapas de Aprender se giran como en Explorar (Ajustes 2, Paso 3): botón de perspectiva, brújula (vuelve a "Norte arriba") y gestos; empiezan con la última perspectiva elegida. Las preguntas que dependen de una entrada (`fixedView`: Brújula, Escalera difícil) fijan esa vista; si la persona gira el mapa, aparece "Volver a la vista de la pregunta". En Practicar el mapa sigue con la vista de la pregunta.
- Datos: 16 calles, 78 esquinas (x, y de la imagen + lat/lon de OSM), 141 cuadras, 47 lugares (lista de Camila, Fase 4 Paso 3 y Ajustes Paso 5; todos del grupo "esenciales"), 13 puntos de referencia, 14 portadas (7 entradas, 6 salidas, 1 doble), 5 accesos a la Av. España, 18 dudas resueltas (ver src/data/DUDAS.md). Fase 2 agrega en geometry.ts: plazas, pasto, monumento, pileta, caminos y calzadas dobles (Av. España y Gamarra), todo de OSM.
- La imagen es un esquema: en el BORDE del óvalo manda OSM; en el CENTRO manda la imagen, salvo que Camila confirme otra cosa.
- Cada dato tiene `source`: `mapa`, `osm` o `confirmado-camila`. Para ubicar un lugar manda OSM (desde la Fase 4, Paso 3); su x, y en la imagen se calcula solo para comparar.
- En la imagen el norte apunta a 135° (abajo a la derecha).
- src/data/geometry.ts se GENERA con `npm run osm:geometry`; no editar a mano. Los datos crudos de OSM están en referencia/osm/ (privado).
- Pantalla "Verificar" = herramienta interna. Explorar: src/screens/ExploreScreen.tsx (estado), src/components/MapCanvas.tsx (gestos; fondo en metros en BaseMap.tsx, nombres/flechas/íconos en mapOverlay.tsx) y la lógica en src/logic (cityMap, explore, exploreLayout, perspective, portals, search, hitTest, mapView, settingsStore). Preferencias guardadas con Zustand en localStorage (`intramuros-explorar`).
- Panel plegable (Ajustes 2, Paso 2), igual en Explorar, lecciones y preguntas: en la compu, pestaña grande (44 × 64 px) pegada al borde derecho del panel, a media altura (plegado, queda en el borde izquierdo del mapa); en el celular, panel de abajo con 3 alturas (mínima, media, completa) y manija. Piezas en src/components/PanelParts.tsx; medidas en src/logic/exploreLayout.ts.
- Crédito obligatorio visible en el mapa: "© OpenStreetMap contributors".
- Pendiente para el final, no ahora: falsas alarmas conocidas de scripts/osm-compare.ts.
- Ideas aprobadas para fases futuras (no hacerlas antes):
  - Fase 8: "Vista previa del Taxista": un autito recorre la ruta respetando los sentidos, con una flecha de giro en cada esquina.
  - Fase 8: "Mapa de calor de progreso": calles y lugares pintados de claro a intenso según cuánto los domina cada persona.

## Reglas de trabajo
- Muestra tu plan antes de cambios grandes.
- Un commit por tarea terminada, con mensaje en español.
- Código y nombres en inglés; textos de la interfaz y comentarios en español.
- Al terminar cada tarea: resumen en español (qué hiciste, qué archivos, cómo probarlo).
