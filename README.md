# shorts-engine

Nació para videos largos. Pese al nombre, genera video 16:9 y 9:16 desde un mismo guion.

<img src="assets/diagramas/recorrido.svg" alt="Recorrido del motor. Un solo archivo, escenas.json, junto con los tiempos de cada palabra, declara una salida horizontal 16:9 y una vertical 9:16. Antes de renderizar se chequean las dos; si algo falla, no se renderiza nada. Después, de a una salida por vez: mezcla de audio, dibujo y codificación, y verificación del mp4. Si la verificación pasa, sale el video final; si falla, ese video no se publica y queda el anterior." width="720">

Requiere Node ≥22 (CI en 26), FFmpeg con libx264 y FFprobe en PATH o indicados por MOTOR_FFMPEG y MOTOR_FFPROBE. Probado con FFmpeg 9.1 en Windows x64. El motor no distribuye ni instala FFmpeg.

```sh
npm ci
npm test
npm run demo
```

La demo sintetiza el sonido y verifica el candidato antes de publicar `build/demo/horizontal/salida.mp4` (1920×1080) y `build/demo/vertical/salida.mp4` (1080×1920), de 12 s a 30 fps. Además de pistas, volumen y marcas, compara la imagen de cada cuadro con la compuesta y el audio con la mezcla, frase por frase y en ventanas de 100 ms. El plazo sin avance de cada proceso se ajusta en milisegundos con MOTOR_PLAZO_MS.

![Segunda tarjeta de la demo](tests/oro/win32-x64/330.png)

El diagrama se escribe desde `scripts/diagrama.mjs`: después de cambiarlo, `npm run diagrama` y copiar en `assets.json` el sha256 que imprime.
