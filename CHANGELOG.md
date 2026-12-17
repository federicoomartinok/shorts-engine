# Cambios

## Sin publicar

- Cambió el formato de `escenas.json` (versión 1). `rotulo` y `texto` pasan a `parametros`, obligatorio en cada escena y validado por el esquema de la animación que nombra `anim`. En `linea.json` van los parámetros resueltos y la versión del módulo.
- Las animaciones se registran en `src/modulos.mjs`. Un módulo marca sus instantes con `ancla: true`; `veredicto.en` usa el mismo tipo y admite también segundos y `fin`.
- Se rechazan las anclas y los énfasis de puntuación sola, como una raya.
- Cambió el formato de `escenas.json` (versión 1). La lista obligatoria `voz` reemplaza los campos de escena `toma`, `frase` y `pausa`. Admite varias tomas o silencio. En `linea.json` la voz se guarda por toma y los subtítulos solo describen lo visible.
- Las anclas permiten elegir una toma. Los bloques escritos excluyen palabras recortadas y avisan si quedan lejos de la voz. Se distinguen los puntos iniciales de `.NET` y `.5` y se rechazan anclas y énfasis de puntuación sola.

- El MP4 guarda su duración exacta aunque no sea un número entero de milésimas; con FFmpeg 8 esos videos se rechazaban.
- El README muestra el recorrido del motor en un diagrama animado (`npm run diagrama`).
- `fps` admite 24, 25, 30, 50 y 60. Un movimiento dura lo mismo en segundos en los cinco, y el desvío de audio admitido es de un cuadro, con un tope de 1600 muestras.
- Una escena sin `ventana` dura su voz más la pausa, en muestras; antes se completaba hasta un cuadro. Solo la última se completa.
- `audio.lufs` fija el objetivo de volumen del proyecto, de -24 a -12 (-14 por defecto). La tolerancia y el pico no cambian.
- La frase de una escena y su toma se comparan en la misma forma Unicode (NFC).
- Todo texto se dibuja con una sola función y con su id. Antes de renderizar se comprueba que lo pintado sea lo declarado, con la misma escala en los dos ejes, y que cada texto se vea en la imagen compuesta (`TEXTO_NO_SE_VE`).
- Cada escena puede pedir `subtitulos`: grupos por cantidad de palabras y pausas, o bloques escritos con sus tiempos, con palabras destacadas (`enfasis`). Sin eso siguen palabra por palabra.
- Una cola de silencio digital ya no genera un falso desfase ni oculta el desfase de la parte audible.
- Un desfase que la búsqueda de a cuatro muestras no puede ver se informa con su valor real: el candidato salteado se recalcula con todas las muestras y, si no explica la señal, la frase se mide entera de a una. Dos impulsos iguales no dan una coincidencia falsa en cero que oculte el desfase real.
- No se publica si un archivo ya verificado cambió antes de reemplazar el indicador.
- Si el indicador no nombra una corrida existente de una salida, no se borra ninguna corrida de esa salida.

- `escenas.json` declara `version`, `fps` y `salidas` con su formato y sus zonas. Cada salida tiene carpeta, máster y verificación propios, en `build/demo/<id>/`.
- Cada escena tiene `rotulo` y dura lo que su toma o una `ventana` en muestras; la cantidad de escenas es libre.
- Cada formato tiene su composición, con tamaño mínimo de texto y zona segura.
- Las ráfagas y marcas de sincronía se comprueban solo en la demo; el resto de la verificación sale de `linea.json`.
- La verificación compara Y, Cb y Cr en celdas de 8×8 de todos los cuadros y el audio por banda cada 100 ms. Las referencias se procesan en flujo.
- Se publican juntas: un único `build/demo/aprobado.json` nombra la corrida de cada salida y los SHA-256 de su video, línea, firmas y mezcla, y se cambia con un solo reemplazo después de verificarlas todas. Sin un indicador legible no se borra ninguna corrida. La demo imprime las rutas aprobadas.
- Solo se publica el candidato de la corrida en curso.
- Se rechaza un píxel de aspecto distinto de 1:1 y los metadatos que rotan, espejan, recortan o proyectan la imagen.
- No se publica un candidato que cambió mientras se lo verificaba.
- Una palabra que no llega a un cuadro se muestra junto a la vecina, con su voz entera; si no tiene con quién, o si no queda video donde decirla, se rechaza con `PALABRA_SIN_CUADRO`. `recortarVoz` solo quita lo que cae fuera de la ventana.
- El interlineado vertical se abre cuando la tinta de dos renglones se tocaría, y la composición se rechaza si dos renglones de un mismo texto se pisan.
- Se rechazan los textos sin caracteres visibles.
- Un PID reutilizado ya no bloquea el candado de render. Si Windows no deja consultar cuándo nació el proceso, el candado se respeta y se informa ocupado mientras ese proceso viva.
- `@napi-rs/canvas` pasa de 1.1.1 a 1.2.1 (Skia m158), sin cambios en los cuadros de la demo.
- Si se deniega el acceso al leer el candado, se conserva el archivo del dueño.
- En Windows, dos procesos que recuperan el mismo candado ya no terminan con `EPERM`: el segundo informa que la PC está ocupada.

## 0.1.0 - 2026-12-12

- Primera demo sintética con controles audiovisuales.
