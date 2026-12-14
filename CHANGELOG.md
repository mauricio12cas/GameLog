# Changelog — GameLog

## v4 · 2026-12-14 — Listas como app (propuesta C)

- **Filtros:** Estado, Plataforma, Ubicación y Orden son botones redondos. Al tocar uno se abre debajo un panel con todas las opciones como botones, con "Restablecer". Ya no aparece la lista de Safari.
- **Formulario:** Lista, Estado, Ubicación y Calificación se eligen tocando botones siempre visibles, en vez de listas desplegables.
- **Sensación de app:** los botones no seleccionan texto ni abren menús de Safari al mantenerlos presionados, la pantalla no rebota al llegar al borde y los campos de número no muestran flechas.
- La caché de la app pasa a `gamelog-v4`.

## v3 · 2026-12-14 — Tamaño del juego automático

- Al buscar un juego, la app llena sola el campo **Tamaño (GB)** con el dato de Wikidata ("tamaño de los datos").
- Si Wikidata tiene tamaños distintos por plataforma, al tocar el botón de tu plataforma se pone el de esa plataforma. Sin plataforma elegida usa el tamaño general, o el mayor si solo hay por plataforma.
- Muchos juegos todavía no tienen este dato en Wikidata; en ese caso el campo queda vacío para llenarlo a mano.
- La caché de la app pasa a `gamelog-v3`.

## v2 · 2026-12-14 — Autocompletar datos del juego

Al escribir el nombre de un juego, la app llena sola el año, el género, el desarrollador y una descripción corta (3 oraciones, en español cuando existe). Los datos salen de Wikipedia y Wikidata, sin clave de API.

- **Reemplaza todo:** si encuentra un dato, sustituye lo que hubiera en ese campo.
- **Plataforma:** debajo del campo aparecen como botones las plataformas encontradas (Microsoft Windows, PlayStation 4, Nintendo Switch…) para tocar la tuya. También se puede escribir a mano.
- **Botón "Otra":** cambia la portada y los datos juntos, y muestra qué juego eligió, por ejemplo "The Witcher 3: Wild Hunt (1 de 2)". Si el siguiente resultado no tiene algún dato, ese campo se vacía en lugar de quedarse con el del juego anterior.
- **Solo videojuegos:** se descartan las páginas que no son de un juego (series, libros, personajes).
- **Ficha:** muestra la descripción debajo del título y el desarrollador en los datos. La búsqueda de la lista también encuentra juegos por desarrollador.
- **Actualización:** la caché de la app pasa a `gamelog-v2`, así que el iPhone toma la nueva versión la siguiente vez que se abra con internet.

## v1

- Versión inicial: lista de juegos, ficha, portadas automáticas y uso sin conexión (PWA).
