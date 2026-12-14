# Qué verifica la publicación

El motor compara el candidato decodificado con dos referencias de la misma corrida, antes de renombrarlo. Verifica también el identificador de corrida en el candidato y en la línea, las huellas SHA-256 de las referencias, que el candidato no cambie mientras se lo verifica, formato, píxel de aspecto 1:1 (o sin declarar), que no haya metadatos de rotación, espejado, recorte o proyección, PTS, cantidad de cuadros y muestras, volumen integrado, pico y sincronía de las tres marcas de la demo. Si falla un control o se agota el espacio al escribir la referencia, no se reemplaza el máster.

La referencia describe lo que produjo el compositor. Un error que ya está en la composición o en la mezcla puede pasar. No se garantiza igualdad bit a bit, legibilidad del texto ni autenticidad frente a quien pueda reescribir a la vez todas las referencias y el candidato.

El motor detecta cambios accidentales en sus archivos mientras trabaja, pero no protege contra otro programa que escriba a propósito en su carpeta e ignore el candado. Antes de cambiar el indicador vuelve a calcular las huellas de cada salida y no publica si alguna difiere de la tomada al verificarla.

## Imagen

En cada cuadro se promedian los valores R, G y B de cada celda de 8×8 píxeles. El motor calcula Y, Cb y Cr con BT.709 de rango limitado, redondeando una vez por canal. La luminancia usa 0,2126 R + 0,7152 G + 0,0722 B. Los códigos de Y van de 16 a 235 y los de croma de 16 a 240. Se contrasta con el plano decodificado reducido por área a 240×135 o 135×240, con las tres componentes a igual resolución.

Se toma la raíz del promedio de los errores al cuadrado (RMS) en cada región de 16×16 celdas (128×128 píxeles). La última región se desplaza hacia adentro para incluir el borde inferior o derecho sin reducir la superficie evaluada. Basta una región de un canal de un cuadro por encima del límite para bloquear. Se conserva además la comparación temporal de luminancia con los cuadros vecinos cuando difieren más de tres niveles en alguna celda. Se consideran hasta tres por lado a 24, 25 y 30 fps, cinco a 50 fps y seis a 60 fps. Un cuadro quieto repetido en lugar de otro idéntico es indistinguible por contenido.

Los límites RMS son **1,55 para Y y 3,60 para Cb y Cr**. Al reducir el candidato se indican los centros de croma a media muestra en ambos ejes (`in_h_chr_pos=128:in_v_chr_pos=128`). Sin ese ajuste, incluso con x264 sin pérdida el error máximo en bordes saturados llegaba a 3,50 y 4,02 en Cb y Cr. La codificación de la demo se mantiene intacta.

| Control en FFmpeg 9.1 | Y | Cb | Cr |
|---|---:|---:|---:|
| Demo fiel | 0,62 | 1,13 | 1,03 |
| Demo recodificada con x264 veryfast CRF 16 | 0,95 | 1,57 | 1,33 |
| Bordes saturados sin pérdida de x264 | 0,40 | 1,02 | 1,34 |
| Textura en movimiento | 0,67 | 0,76 | 0,75 |
| Ruido fino en RGB | 0,82 | 1,72 | 1,77 |
| Demo en grises | 0,95 | 13,09 | 17,00 |
| Demo con matriz BT.601 | 3,05 | 1,84 | 1,78 |
| Demo con rango completo | 13,56 | 2,20 | 4,00 |

Se rechazan los tres errores de color aun con etiquetas BT.709. En la textura y el ruido, respectivamente, la matriz errónea dio 1,91 y 2,03 en Y, el rango equivocado dio 6,42 y 2,60 en Y y los grises dieron 4,89 y 5,98 en Cb. La calibración cubre el perfil del motor. Una segunda codificación con pérdidas mayores (por ejemplo CRF 28, Y 2,17) puede fallar aun sin edición.

En la demo se rechazan una zona dañada de 96×64 (Y 44,03), un cuadro en movimiento repetido (123,38) y la línea negra de 264×2 sobre el sello durante un segundo (8,62). En un solo cuadro, los trazos horizontal de 264×2 y vertical de 2×96 sobre el sello dieron 5,96. El contraste entre el negro y el fondo claro del sello ronda 207 niveles Y. En textura y ruido la línea horizontal dio 7,68 y 6,94. Sobre fondo oscuro se prueba blanco, con unos 186 niveles de contraste. Negro sobre el mismo fondo oscuro tiene unos 33 niveles de contraste y puede pasar.

Un trazo de dos píxeles con contraste de 160 niveles Y que cruza una celda completa cambia su media en 40 niveles si ambas filas caen dentro de la celda. Si cruza el borde entre dos celdas, aporta 20 a cada una. El RMS depende de la longitud dentro de la región. Cambios de signo opuesto dentro de una celda pueden cancelarse. El contraste relevante es el que sobrevive a la codificación.

La diferencia depende también de la forma de la letra. En dos firmas sin codificar con la fuente de la demo, en (160, 200) sobre un lienzo horizontal, cambiar 8 por 9 a 28 px dio 1,02 de RMS en Y y quedó debajo del piso. Cambiar 1 por 8 dio 4,82. A 38 px se midieron 2,50 y 9,44, respectivamente. El tamaño de 38 px es una simulación de tamaño de letra, sin validar un video vertical.

## Audio

Se decodifican juntos el AAC y la mezcla propia a 48 kHz y se resta muestra por muestra en el mismo instante. Dos filtros de primer orden con coeficientes 0,04 y 0,4 separan el error en tres bandas solapadas. Se miden la salida lenta, la diferencia de las dos salidas y el resto respecto de la rápida. La suma reconstruye el error. Los filtros mantienen su estado entre ventanas consecutivas de 4.800 muestras (100 ms).

El nivel de error se expresa en RMS absoluto respecto de escala completa. No se divide por la energía de una pausa casi muda. Una anomalía breve repartida entre ventanas o un tono que cae en el cruce de dos bandas pueden quedar por debajo del límite. La correlación se conserva para reconocer posiciones ambiguas en las frases y localizar las marcas de sincronía.

El límite es 0,010 RMS en cada banda. Los tonos de prueba tienen amplitud de pico 0,025 (−32,04 dBFS), duran 500 ms y se añaden antes de codificar. El control cubre 120, 1.000, 3.000 y 10.000 Hz sobre palabra y pausa, incluyendo la base de 150 Hz que sigue sonando entre las frases de la demo. También se ensayan silencio digital y una voz armónica sintética con una pausa de amplitud 0,00001.

| Audio, FFmpeg 9.1 | Grave | Medio | Agudo |
|---|---:|---:|---:|
| Demo fiel | 0,001525 | 0,003455 | 0,003834 |
| Recodificación AAC 192 kbit/s | 0,003016 | 0,005433 | 0,003912 |
| Recodificación AAC 96 kbit/s | 0,003033 | 0,007310 | 0,005710 |
| Voz armónica fiel | 0,000573 | 0,000223 | 0,000058 |
| Tono de 3 kHz sobre palabra | 0,003016 | 0,013034 | 0,008534 |

En la voz armónica, el menor máximo entre los ocho tonos dio 0,01261. El clic de 16 muestras de amplitud 0,45 dio 0,01880. El ruido añadido de amplitud ±0,04 dio 0,01557, un corte de 200 ms dio 0,09528, bajar a la mitad el nivel dio 0,06073 e invertir el audio dio 0,14225. Son resultados de esos ejemplos. Un clic aislado de una muestra o una bajada de nivel pequeña pueden pasar. Como el límite es absoluto, un sonido cuyo nivel en cada banda no pasa de 0,010 RMS (unos −40 dBFS), por ejemplo una música muy tenue en una pausa, puede faltar entero sin que la verificación lo vea. El control anterior, relativo a la energía de cada ventana, lo detectaba en una pausa.

Cada toma se mide desde el inicio de la primera palabra audible hasta el final de la última. Se omiten las escenas mudas. La medición del desfase por toma admite un cuadro con un máximo de 1600 muestras. El límite es de 1600 muestras a 24, 25 y 30 fps, 960 a 50 fps y 800 a 60 fps. Cada tramo de hasta seis segundos se compara si tiene energía mayor que cero. Solo se excluye de la correlación el silencio digital, que sigue bajo control por bandas. En una frase de siete segundos, el último segundo mudo no debe ocultar un desplazamiento de 3200 muestras. Incluso un impulso de amplitud 2⁻²⁰ (energía 2⁻⁴⁰) permite detectar ese desplazamiento.

## Almacenamiento

Cada cuadro usa 97.200 bytes sin comprimir más 4 bytes de longitud. Se guarda con DEFLATE y una longitud cero reutiliza la referencia anterior. La escritura y lectura son secuenciales. En la comparación se conservan hasta siete referencias de imagen a 24, 25 y 30 fps, once a 50 fps y trece a 60 fps. También se mantienen el cuadro decodificado y los búferes de audio de duración acotada. La huella de cada archivo se calcula en flujo. La mezcla WAV mono de 32 bits añade 192.000 bytes por segundo más el encabezado.


Estimaciones lineales en MB decimales. La textura y el ruido corresponden a diez cuadros generados por código. El tamaño cambia según el movimiento y el detalle. La última columna indica el volumen bruto de muestras por guardar, sin contar cabeceras ni la pequeña expansión posible de DEFLATE.

| Duración y cadencia | Tarjetas | Textura | Ruido fino | Sin comprimir |
|---|---:|---:|---:|---:|
| 4 min a 30 fps | 6,70 | 256,24 | 416,94 | 699,84 |
| 10 min a 30 fps | 16,75 | 640,59 | 1.042,34 | 1.749,60 |
| 10 min a 60 fps | 33,49 | 1.281,18 | 2.084,69 | 3.499,20 |
