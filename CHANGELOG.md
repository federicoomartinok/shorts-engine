# Cambios

## Sin publicar

- El README muestra el recorrido del motor en un diagrama animado (`npm run diagrama`).
- `escenas.json` declara `version`, `fps` y `salidas` con su formato y sus zonas. Cada salida tiene carpeta, máster y verificación propios, en `build/demo/<id>/`.
- Cada escena tiene `rotulo` y dura lo que su toma o una `ventana` en muestras; la cantidad de escenas es libre.
- Cada formato tiene su composición, con tamaño mínimo de texto y zona segura.
- Las ráfagas y marcas de sincronía se comprueban solo en la demo; el resto de la verificación sale de `linea.json`.
- La verificación compara la imagen de todos los cuadros y todo el audio con lo compuesto.
- Solo se publica el candidato de la corrida en curso.
- Se rechazan los textos sin caracteres visibles.
- Un PID reutilizado ya no bloquea el candado de render.
- `@napi-rs/canvas` pasa de 1.1.1 a 1.2.1 (Skia m158), sin cambios en los cuadros de la demo.

## 0.1.0 - 2026-12-12

- Primera demo sintética con controles audiovisuales.
