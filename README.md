# Nuestros viajes

Aplicación web para organizar viajes en un mapa: alojamiento, sitios, rutas por día, notas y fotos.
Es estática y no necesita compilarse, así que GitHub Pages puede servir esta carpeta tal cual.

- **Probar en local:** `npm start` y abrir http://localhost:8080
- **Pruebas:** `npm test`

## Dónde están los datos

Los viajes y las fotos se guardan en el navegador de cada dispositivo. **No subas al repositorio archivos de viaje exportados** (`Viaje-*.txt`): si es público, cualquiera podría verlos.

- **Enlace:** lleva el viaje comprimido detrás de `#`, sin fotos. Esa parte no se envía al servidor.
- **Archivo:** un `.txt` con el viaje y sus fotos reducidas. En Android, con la aplicación instalada desde Chrome, se puede compartir desde WhatsApp directamente a la aplicación.

## Servicios externos

- Mapas: [OpenFreeMap](https://openfreemap.org/), sin clave ni garantía de servicio.
- Búsqueda: [Nominatim](https://operations.osmfoundation.org/policies/nominatim/), máximo una petición por segundo y sin autocompletar. Recibe el texto buscado.
- Indicaciones: se abren en Google Maps al pulsar el botón.
- Biblioteca de mapas: MapLibre GL JS 6.23.1, incluida en `vendor/`.
