# shorts-engine

Genera video horizontal (1920×1080) y vertical (1080×1920) con un mismo guion.

Requiere Node ≥22 (CI en 26), FFmpeg con libx264 y FFprobe en PATH o indicados por MOTOR_FFMPEG y MOTOR_FFPROBE. Probado con FFmpeg 9.1 en Windows x64. El motor no distribuye ni instala FFmpeg.

```sh
npm ci
npm test
npm run demo
```

La demo sintetiza el sonido y verifica cada candidato antes de publicar las salidas (12 s, 1080p30). Además de pistas, volumen y marcas, compara los tres canales de cada cuadro con la composición y el audio con la mezcla por bandas en ventanas de 100 ms. Consultá los [límites medidos de la verificación](VERIFICACION.md). El plazo sin avance de cada proceso se ajusta en milisegundos con MOTOR_PLAZO_MS.

## Dónde queda el video

La demo imprime las dos rutas aprobadas. Leé `build/demo/aprobado.json`: es un único indicador con la lista `salidas`. De cada una, `id` y `corrida` identifican la carpeta `build/demo/<id>/corridas/<corrida>/`, que contiene `salida.mp4`, `linea.json`, `firmas.bin` y `mezcla.wav`; `sha256` guarda la huella de esos cuatro archivos.

El indicador se cambia con un solo reemplazo, después de verificar todas las salidas: nombra las de la corrida nueva o las de la anterior, nunca una mezcla. Si falla la composición, la verificación o ese reemplazo, sigue nombrando las anteriores. Solo se borran las corridas que no nombra, y ninguna si no se puede leer. La carpeta rechazada queda disponible hasta que termine la siguiente corrida de esa salida. Para conservar una versión anterior, copiala antes de volver a ejecutar la demo.

![Segunda tarjeta de la demo](tests/oro/win32-x64/330.png)
