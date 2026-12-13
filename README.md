# shorts-engine

Nació para videos largos. Pese al nombre, hoy genera video 16:9. El formato vertical no está probado.

Requiere Node ≥22 (CI en 26), FFmpeg con libx264 y FFprobe en PATH o indicados por MOTOR_FFMPEG y MOTOR_FFPROBE. Probado con FFmpeg 9.1 en Windows x64. El motor no distribuye ni instala FFmpeg.

```sh
npm ci
npm test
npm run demo
```

La demo sintetiza el sonido y verifica el candidato antes de publicar `build/demo/salida.mp4` (12 s, 1080p30). Además de pistas, volumen y marcas, compara los tres canales de cada cuadro con la composición y el audio con la mezcla por bandas en ventanas de 100 ms. Consultá los [límites medidos de la verificación](VERIFICACION.md). El plazo sin avance de cada proceso se ajusta en milisegundos con MOTOR_PLAZO_MS.

![Segunda tarjeta de la demo](tests/oro/win32-x64/330.png)
