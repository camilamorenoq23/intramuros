# Dudas sobre los datos del mapa

Reglas:
1. **El mapa de la imagen manda**, salvo cuando Camila confirma la realidad; en ese caso se usa la realidad y se anota la fuente (`confirmado-camila`).
2. **La imagen es un esquema.** En los bordes del óvalo, donde el dibujo se aprieta, manda OpenStreetMap (fuente `osm`). En el centro, donde la imagen es clara, manda la imagen, salvo confirmación de Camila.

**Estado: todas las dudas están resueltas.**

La versión que usa el código está en `doubts.ts` (mismos ids). Si cambias una, cambia la otra.

## Dudas de lectura del mapa

### D1 · Sentido de la Av. España — resuelta
- **Qué se veía:** 6 flechas en el anillo que no formaban un solo sentido de giro.
- **Decisión:** doble sentido en todo el anillo.
- **Por qué:** así es en la realidad.
- **Fuente:** confirmado-camila.

### D2 · Pizarro entre la Av. España y Orbegoso — resuelta
- **Qué se veía:** la franja peatonal empieza en Orbegoso; el tramo de arriba no tenía flecha.
- **Decisión:** tramo vehicular con sentido ↓ (los autos entran desde Av. España/Av. Larco y bajan hacia la Plaza de Armas). En Orbegoso deben girar por Orbegoso (→). De Orbegoso a Estete: peatonal; luego la Plazuela El Recreo. La ▲ junto a Av. Larco no es de Pizarro.
- **Por qué:** la realidad corrige al mapa.
- **Fuente:** confirmado-camila.

### D3 · Cruces sobre el Pizarro peatonal — resuelta
- **Qué se veía:** la franja peatonal se dibuja continua sobre Gamarra, Junín y Colón.
- **Decisión:** Gamarra, Junín, Colón y Estete sí cruzan Pizarro en auto. Por el Pizarro peatonal no se avanza en auto a lo largo. En los datos: las cuadras de Pizarro son `pedestrian` y las de las calles transversales siguen siendo normales.
- **Por qué:** así es en la realidad; importa para el juego del Taxista.
- **Fuente:** confirmado-camila.

### D4 · Atahualpa — resuelta
- **Qué se veía:** su rótulo cruzaba la Av. España hasta Grau, a la altura de Gamarra.
- **Decisión:** Atahualpa está fuera del óvalo. Adentro, ese tramo es Gamarra hasta la Av. España.
- **Por qué:** el rótulo solo invade el óvalo; la calle interior es Gamarra.
- **Fuente:** mapa (decisión del mentor).

### D5 · Gamarra al este de Zepita — resuelta (reemplazada por O4)
- **Qué se veía:** un rectángulo verde con una cancha, sin nombre, donde seguiría Gamarra.
- **Decisión original:** Gamarra termina en Zepita. El ícono verde sin nombre no se incluye.
- **Reemplazada por O4:** Gamarra sigue hasta la Av. España (cuadra de doble sentido).
- **Por qué:** OSM y Google Maps muestran que Gamarra continúa.
- **Fuente:** confirmado-camila.

### D6 · Serpost e Hidrandina (ícono vs. texto) — resuelta
- **Qué se veía:** el ícono en una manzana y el texto en la vecina.
- **Decisión:** para todos los lugares manda la posición del ÍCONO. Serpost: esquina Independencia × Bolognesi, manzana A. Ugarte/Bolognesi · Pizarro/Independencia. Hidrandina: manzana Colón/Av. España · San Martín/Av. España.
- **Por qué:** el ícono marca el lugar; el texto se desplaza para no tapar otras cosas.
- **Fuente:** confirmado-camila.

### D7 · Dónde nace la Av. Túpac Amaru — resuelta (reemplazada por O8)
- **Qué se veía:** sale en diagonal muy cerca de donde nace Av. Perú.
- **Decisión original:** punto de entrada abajo, junto a Av. Perú.
- **Reemplazada por O8:** se quita de las entradas.
- **Por qué:** según OSM no toca la Av. España.
- **Fuente:** osm.

### D8 · Otras entradas — resuelta
- **Qué se veía:** Jr. Unión sale del óvalo; Av. 28 de Julio y Av. 9 de Octubre no parecen tocarlo.
- **Decisión:** se agrega Jr. Unión como entrada (tipo jirón, continuación de Ayacucho). No se incluyen Av. 28 de Julio ni Av. 9 de Octubre.
- **Por qué:** solo entran las vías que nacen en el anillo.
- **Fuente:** mapa (decisión del mentor).

## Diferencias con OpenStreetMap (todas resueltas)

Se compararon nuestros datos con OpenStreetMap (OSM) usando el **orden de los cruces** de cada calle y el sentido de cada cuadra (`npm run osm:compare`; reporte privado en `referencia/osm/REPORTE.md`). Datos de verificación y coordenadas reales: © OpenStreetMap contributors (ODbL).

### O1 · Esquina A. Ugarte · Ayacucho · Av. España — resuelta
- **Diferencia:** en nuestros datos era una sola esquina; en OSM son cruces separados.
- **Decisión:** se separa la esquina. A. Ugarte llega a la Av. España por su cuenta y Ayacucho empieza en la Av. España.
- **Por qué:** es un borde del óvalo, donde la imagen se aprieta: manda OSM.
- **Fuente:** osm.

### O2 · Grau llega hasta Colón — resuelta
- **Diferencia:** en nuestros datos Grau terminaba en Junín; en OSM sigue hasta Colón.
- **Decisión:** Grau sigue hasta Colón y luego hasta la Av. España. Junín cruza Grau antes de llegar a la Av. España. Sentidos de las cuadras nuevas según OSM: Grau ↑, Junín →, Colón ←.
- **Por qué:** borde del óvalo: manda OSM.
- **Fuente:** osm.

### O3 · Zepita llega hasta Colón — resuelta
- **Diferencia:** en nuestros datos Zepita terminaba en Junín; en OSM sigue hasta Colón.
- **Decisión:** Zepita sigue hasta Colón. Sentidos según OSM: Zepita ↑, Colón ←.
- **Por qué:** borde del óvalo: manda OSM.
- **Fuente:** osm.

### O4 · Gamarra después de Zepita — resuelta
- **Diferencia:** en nuestros datos (D5) Gamarra terminaba en Zepita; en OSM sigue hasta la Av. España.
- **Decisión:** Gamarra sigue hasta la Av. España. Esa cuadra tiene dos calzadas separadas por un jardín, una por sentido: es de doble sentido. Reemplaza la decisión D5.
- **Por qué:** OSM lo muestra y Camila lo confirmó con Google Maps.
- **Fuente:** confirmado-camila.

### O5 · Estete después de San Martín — resuelta
- **Diferencia:** en nuestros datos Estete terminaba en San Martín; en OSM sigue hasta la Av. España.
- **Decisión:** Estete sigue hasta la Av. España. Sentido según OSM: →.
- **Por qué:** borde del óvalo: manda OSM.
- **Fuente:** osm.

### O6 · Última cuadra de Junín (Zepita → Av. España) — resuelta
- **Diferencia:** en nuestros datos era de un solo sentido; en OSM tiene dos ramales.
- **Decisión:** es de doble sentido.
- **Por qué:** OSM lo muestra y Camila lo confirmó con Google Maps.
- **Fuente:** confirmado-camila.

### O7 · Pizarro entre Estete y la Av. España — resuelta
- **Diferencia:** en OSM no hay un tramo continuo con el nombre de Pizarro (solo caminos peatonales de la plazuela).
- **Decisión:** se ignora; se mantiene nuestro modelo (Pizarro peatonal + Plazuela El Recreo).
- **Por qué:** para memorizar el centro sirve más nuestro modelo.
- **Fuente:** mapa (decisión del mentor).

### O8 · Av. Túpac Amaru — resuelta
- **Diferencia:** en OSM no llega a la Av. España; nace en la Av. Miraflores.
- **Decisión:** se quita de las entradas; quedan 8. Reemplaza la decisión D7.
- **Por qué:** no toca la Av. España.
- **Fuente:** osm.

### O9 · Vías dentro del óvalo que solo están en OSM — resuelta
- **Diferencia:** OSM tiene Pasaje Armas, Pasaje Modesto Blanco, Pasaje San Agustín, Pasaje Santa Rosa, Plazuela Orbegoso y Quinta Grau, que no están en la imagen.
- **Decisión:** se ignoran por ahora. Quedan anotados como idea para un futuro **"modo experto"**.
- **Por qué:** son detalles para usuarios avanzados.
- **Fuente:** mapa (decisión del mentor).

### O10 · Esquina Bolognesi / Grau / Av. España — resuelta
- **Diferencia:** en nuestros datos las tres calles se juntaban en una sola esquina. En OSM no hay un punto común a las tres: Bolognesi y Grau se cruzan unos 12 m adentro del óvalo, y cada una llega por su cuenta a la Av. España.
- **Decisión:** se acepta OSM y se separa la esquina, igual que en O1. Quedan: el cruce interior Bolognesi × Grau, el punto donde Bolognesi nace en la Av. España y el punto donde Grau termina en la Av. España. Las cuadras cortas nuevas usan el sentido de OSM (Bolognesi entra al centro, Grau sale).
- **Por qué:** es el borde del óvalo, donde el dibujo se aprieta y manda OSM.
- **Fuente:** osm.
