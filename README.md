# shorts-engine

Genera video horizontal (1920×1080) y vertical (1080×1920) con un mismo guion.

Requiere Node ≥22 (CI en 26), FFmpeg con libx264 y FFprobe en PATH o indicados por MOTOR_FFMPEG y MOTOR_FFPROBE. Probado con FFmpeg 9.1 en Windows x64. El motor no distribuye ni instala FFmpeg.

```sh
npm ci
npm test
npm run demo
```

La demo sintetiza el sonido y verifica el candidato antes de publicar cada salida (12 s, 1080p30). Además de pistas, volumen y marcas, compara los tres canales de cada cuadro con la composición y el audio con la mezcla por bandas en ventanas de 100 ms. Consultá los [límites medidos de la verificación](VERIFICACION.md). El plazo sin avance de cada proceso se ajusta en milisegundos con MOTOR_PLAZO_MS.

## Dónde queda el video

La demo imprime las dos rutas aprobadas. En `build/demo/horizontal/` y `build/demo/vertical/`, leé `aprobado.json`. Su campo `corrida` identifica la carpeta `corridas/<corrida>/`, que contiene `salida.mp4`, `linea.json`, `firmas.bin` y `mezcla.wav`. El campo `sha256` guarda la huella de cada archivo.

Todas las salidas se verifican antes de reemplazar los indicadores, uno por salida. Cada reemplazo es atómico. Una interrupción del sistema entre dos reemplazos puede dejar salidas de distintas corridas. Si falla la composición o la verificación, se conservan las aprobadas. La carpeta rechazada queda disponible hasta que termine la siguiente corrida de esa salida. Para conservar una versión anterior, copiala antes de volver a ejecutar la demo.

![Segunda tarjeta de la demo](tests/oro/win32-x64/330.png)
