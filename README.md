# shorts-engine

Nació para videos largos. Pese al nombre, genera video 16:9 y 9:16 desde un mismo guion.

<img src="assets/diagramas/recorrido.svg" alt="La demo usa escenas.json y los tiempos de palabras.json. Se chequean las dos salidas antes de renderizar. Para cada una, primero horizontal 16:9 y después vertical 9:16, se mezcla el audio al volumen del proyecto, se dibuja, se codifica y se verifica el mp4. Solo si ambas pasan se aprueban las dos. Un solo aprobado.json nombra, para cada salida, la corrida de corridas/{id}/salida.mp4. Si falla una verificación, no se publica ninguna y se conservan las anteriores." width="720">

El diagrama se escribe desde `scripts/diagrama.mjs`: después de cambiarlo, `npm run diagrama` y copiar en `assets.json` el sha256 que imprime.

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

## Configuración en `escenas.json`

- `fps` admite 24, 25, 30, 50 y 60 cuadros por segundo.
- `audio.lufs` fija el volumen objetivo del proyecto entre -24 y -12 LUFS, con -14 por defecto.

## Animaciones y parámetros

Cada escena elige su animación con `anim` y le pasa `parametros`:

```json
{ "id": "respuesta", "anim": "tarjeta", "voz": [], "ventana": 48000,
  "parametros": { "rotulo": "02   /   RESPUESTA", "texto": "Cuatro iguales." } }
```

`src/modulos.mjs` exporta el registro. Un módulo es `{nombre, version, esquema, ejemplo, componer: {horizontal, vertical}, dibujar}`: para sumar uno se crea su archivo y se agrega una línea ahí. El JSON nunca carga código. El `esquema` lleva `additionalProperties: false` en la raíz y un campo que sea un instante se marca con `ancla: true`, solo dentro de `properties` e `items`. El módulo recibe el cuadro absoluto, ya resuelto, y `linea.json` guarda esos parámetros y la `version` del módulo.

Entre los campos marcados de un mismo objeto, `en` es un instante dentro de la escena, `desde` y `hasta` marcan lo que dura una acción y `sale` es el cuadro desde el que ya no se ve (si falta, el final). Terminada la acción en `hasta`, lo dibujado sigue en pantalla hasta `sale`.

Por ahora solo `tarjeta` dibuja subtítulos, marcador y sello. Un módulo sin `dibujaCapas` no admite `veredicto` ni `subtitulos` (`CAPA_SIN_DIBUJO`) y no genera subtítulos automáticos.

## Anclas y subtítulos

Un ancla es un número (segundos desde el inicio de la escena), una palabra como `@cierto`, `fin` o `fin-0.5`. En `veredicto.en` y en los parámetros, `@cierto` elige la primera aparición y `@cierto$` la última. Para palabras con cifras o signos usá comillas simples. Por ejemplo, `@'C++'#2+0.3` marca 0,3 segundos después de la segunda aparición de C++, `@'C#'$` marca el último C# y `@'-2'` busca el número negativo. Los sufijos se escriben fuera de las comillas.

Cada escena declara `voz`, por ejemplo `"voz": [{"toma":"a","frase":"uno","pausa":8000},{"toma":"b","frase":"dos"}]`. Cada toma empieza al terminar la última palabra anterior más su pausa en muestras. Los nombres admiten letras minúsculas de a a z y números, con guiones entre grupos, sin repetir una toma en la escena. Con `ventana` omití la pausa final. Para una escena muda usá `"voz": []` con `ventana` y sin subtítulos.

`@cierto#2` y `@cierto$` buscan la segunda y la última aparición en toda la escena. Para limitar la búsqueda usá `@voz-32:cierto`. La selección se hace antes de recortar. Si la palabra queda afuera, ningún ajuste la recupera.

Las anclas y el énfasis ignoran mayúsculas, diferencias entre NFC y NFD y puntuación de frase en los bordes. Así, `¿Cierto?` coincide con `cierto`. Se conservan los acentos y los signos distintivos como `+`, `#`, `%`, `$`, `&`, `@` y el menos de un número.

Cada escena puede incluir `"subtitulos": {"palabras": 3, "enfasis": ["cuadrado"]}`. Se agrupan hasta tres entradas de la toma y se corta al llegar a una pausa de 19 200 muestras (0,4 s), ajustable con `pausa`. El énfasis se aplica por palabra mientras se dice. También se puede destacar una entrada completa. Los bloques usan dos renglones por defecto y admiten de uno a cuatro con `renglones`.

Para fijar los tiempos a mano, usá por ejemplo `"subtitulos": {"bloques": [{"texto": "Un cuadrado", "inicio": 40000, "fin": 120000}, {"texto": "tiene cuatro lados", "inicio": 130000, "fin": 260000}]}`. Los tiempos son muestras desde el comienzo de la escena a 48 kHz. Quien escribe el bloque decide cuándo aparece, incluso antes de la voz. Los textos deben reproducir las palabras que se oyen, en orden. Ningún bloque cruza entre tomas. Si se conocen los tiempos por palabra y el bloque no coincide en el tiempo con ninguna de las suyas, aparece `BLOQUE_LEJOS_DE_LA_VOZ` en consola y en `linea.avisos`.

## Qué se comprueba antes del render

El motor controla las cajas y el dibujo de cada cuadro. Para medir la visibilidad compara la composición con tinta y sin ella tras la entrada, al 25 %, 50 % y 75 %, en el último cuadro visible y cuando cambian otras capas declaradas, incluidos sello, marcador y subtítulos. También comprueba las palabras destacadas. Un cambio entre muestras puede pasar inadvertido.

Los módulos son código de confianza. El control intercepta las llamadas de texto durante la composición y el dibujo, incluso sobre otro lienzo. Si un módulo pega como imagen texto ya dibujado en otro lienzo fuera de ese control, el motor no lo detecta.
