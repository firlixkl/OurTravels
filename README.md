# Nuestros viajes

Aplicación web para organizar viajes en un mapa: alojamiento, sitios, rutas por día, notas y fotos de internet.
Es estática y no necesita compilarse, así que GitHub Pages puede servir esta carpeta tal cual.

- **Probar en local:** `npm start` y abrir http://localhost:8080
- **Pruebas:** `npm test`

## Dónde están los datos

Los viajes se guardan en el navegador de cada dispositivo. Se comparten con un enlace que lleva el viaje comprimido detrás de `#`; esa parte no se envía al servidor.

## Servicios externos

- Mapas: [OpenFreeMap](https://openfreemap.org/), sin clave ni garantía de servicio.
- «Descubrir»: usa los sitios que ya traen las teselas del mapa (OpenStreetMap), sin otro servidor. No hay precios ni valoraciones; para eso abre Google, Booking o Airbnb.
- Búsqueda: [Nominatim](https://operations.osmfoundation.org/policies/nominatim/), máximo una petición por segundo y sin autocompletar. Recibe el texto buscado.
- Fotos, descripciones y lugares destacados: Wikipedia, Wikidata y Wikimedia Commons, sin clave. Reciben el nombre y la posición del sitio. Cada foto muestra su autor y su licencia.
- Fotos de Google, reseñas e indicaciones: se abren en Google Maps o Waze al pulsar el botón.
- Biblioteca de mapas: MapLibre GL JS 6.23.1, incluida en `vendor/`.
