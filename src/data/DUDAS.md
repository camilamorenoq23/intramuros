# Dudas sobre los datos del mapa

Regla general: **el mapa de la imagen manda**, salvo cuando Camila confirma la realidad; en ese caso se usa la realidad y se anota la fuente (`confirmado-camila`).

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

### D5 · Gamarra al este de Zepita — resuelta
- **Qué se veía:** un rectángulo verde con una cancha, sin nombre, donde seguiría Gamarra.
- **Decisión:** Gamarra termina en Zepita. El ícono verde sin nombre no se incluye.
- **Por qué:** en la imagen no hay calle ahí.
- **Fuente:** mapa.

### D6 · Serpost e Hidrandina (ícono vs. texto) — resuelta
- **Qué se veía:** el ícono en una manzana y el texto en la vecina.
- **Decisión:** para todos los lugares manda la posición del ÍCONO. Serpost: esquina Independencia × Bolognesi, manzana A. Ugarte/Bolognesi · Pizarro/Independencia. Hidrandina: manzana Colón/Av. España · San Martín/Av. España.
- **Por qué:** el ícono marca el lugar; el texto se desplaza para no tapar otras cosas.
- **Fuente:** confirmado-camila.

### D7 · Dónde nace la Av. Tupac Amaru — resuelta
- **Qué se veía:** sale en diagonal muy cerca de donde nace Av. Perú.
- **Decisión:** punto de entrada abajo, junto a Av. Perú (esquina de Bolívar con la Av. España).
- **Por qué:** es lo más cercano a lo que muestra la imagen.
- **Fuente:** mapa.

### D8 · Otras entradas — resuelta
- **Qué se veía:** Jr. Unión sale del óvalo; Av. 28 de Julio y Av. 9 de Octubre no parecen tocarlo.
- **Decisión:** se agrega Jr. Unión como entrada (tipo jirón, continuación de Ayacucho). No se incluyen Av. 28 de Julio ni Av. 9 de Octubre.
- **Por qué:** solo entran las vías que nacen en el anillo.
- **Fuente:** mapa (decisión del mentor).

## Diferencias con OpenStreetMap (pendientes de Camila)

Se compararon nuestros datos con OpenStreetMap (OSM) usando el **orden de los cruces** de cada calle y el sentido de cada cuadra. Detalle completo en `referencia/osm/REPORTE.md` (privado); entre paréntesis, los números de ese reporte que cubre cada diferencia. **Nuestros datos no se cambiaron**: cada punto espera la decisión de Camila. En la pantalla Verificar se ven en amarillo.

Datos de verificación: © OpenStreetMap contributors (ODbL).

### O1 · Esquina A. Ugarte · Ayacucho · Av. España — diferencia con OSM, pendiente de Camila
- **Nuestros datos:** A. Ugarte, Ayacucho y la Av. España se juntan en una sola esquina.
- **OSM:** son cruces separados. A. Ugarte llega a la Av. España sin tocar Ayacucho, y Ayacucho empieza en la Av. España. (reporte #2, #8, #12)

### O2 · Grau llega hasta Colón — diferencia con OSM, pendiente de Camila
- **Nuestros datos:** Grau termina en Junín, en una esquina con la Av. España.
- **OSM:** Junín cruza Grau y después llega a la Av. España, y Grau sigue una cuadra más, hasta Colón. (reporte #4, #5, #7, #13)

### O3 · Zepita llega hasta Colón — diferencia con OSM, pendiente de Camila
- **Nuestros datos:** Zepita termina en Junín.
- **OSM:** Zepita sigue una cuadra más, hasta Colón (junto a la Av. España). (reporte #5, #9)

### O4 · Gamarra después de Zepita — diferencia con OSM, pendiente de Camila
- **Nuestros datos (decisión D5):** Gamarra termina en Zepita.
- **OSM:** Gamarra sigue después de Zepita hasta la Av. España. (reporte #3)

### O5 · Estete después de San Martín — diferencia con OSM, pendiente de Camila
- **Nuestros datos:** Estete termina en San Martín.
- **OSM:** Estete sigue después de San Martín hasta la Av. España. (reporte #6)

### O6 · Última cuadra de Junín (Zepita → Av. España) — diferencia con OSM, pendiente de Camila
- **Nuestros datos:** un solo sentido (→).
- **OSM:** en esa cuadra hay dos ramales, uno que sale a la Av. España y otro que entra desde ella, así que se puede recorrer en ambos sentidos. (reporte #10)

### O7 · Pizarro entre Estete y la Av. España — diferencia con OSM, pendiente de Camila
- **Nuestros datos:** tramo peatonal de Pizarro (Plazuela El Recreo).
- **OSM:** ahí hay caminos peatonales, pero no forman un tramo continuo con el nombre de Pizarro. (reporte #11)

### O8 · Dónde nace la Av. Túpac Amaru — diferencia con OSM, pendiente de Camila
- **Nuestros datos (decisión D7):** nace en la Av. España, junto a Av. Perú.
- **OSM:** no llega a la Av. España (queda a unos 260 m); nace en la Av. Miraflores. (reporte #14)

### O9 · Vías dentro del óvalo que solo están en OSM — diferencia con OSM, pendiente de Camila
- **OSM** tiene vías con nombre que no aparecen en la imagen: Pasaje Armas, Pasaje Modesto Blanco, Pasaje San Agustín, Pasaje Santa Rosa, Plazuela Orbegoso y Quinta Grau.
- **Pregunta:** ¿se agregan o se ignoran? (reporte #1)

### Lo que sí coincide con OSM
- Los 16 nombres de nuestras calles existen en OSM.
- Orden de cruces idéntico en Bolognesi, D. de Almagro, Orbegoso, Bolívar, Pizarro, Independencia y San Martín.
- Sentido de 118 de las 126 cuadras. Las otras 8: junin-7 (O6) y pizarro-9 (O7) son diferencias; 6 cuadras que tocan las esquinas de O1 y O2 no se pudieron comparar porque esas esquinas no existen igual en OSM.
- Pizarro: vehicular ↓ hasta Orbegoso y peatonal de Orbegoso a Estete.
- Av. España: doble sentido (en OSM, dos calzadas de un sentido cada una).
- Las 14 calles que llegan a la Av. España son las mismas.
- Puntos de entrada de Av. Larco, Moche, Mansiche, Vera Enríquez, Miraflores, El Ejército, Perú y Jr. Unión.
