// Objetivo de volumen integrado. Cada proyecto puede pedir otro dentro del
// rango; la tolerancia y el pico no se configuran. -24 es el objetivo de
// emisión más bajo en uso (ATSC A/85). Sobre -12, con el pico a -1,5 dBTP
// quedan menos de 10,5 dB entre el promedio y el pico, poco para una voz.
export const LUFS = -14
export const RANGO_LUFS = Object.freeze({minimo:-24,maximo:-12})
export const TOLERANCIA_LUFS = 1
export const PICO = -1.5
// La música: dB respecto de la voz mientras hay voz, dB que sube en las pausas,
// segundo del archivo donde empieza y segundos que tarda en entrar.
export const MUSICA = Object.freeze({volumen:-13,subida:5,desde:0,entrada:0.3})
export const RANGO_MUSICA = Object.freeze({
  volumen:{minimum:-40,maximum:0},subida:{minimum:0,maximum:12},desde:{minimum:0,maximum:3600},
  entrada:{minimum:0,maximum:10}
})
