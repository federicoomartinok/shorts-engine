// Objetivo de volumen integrado. Cada proyecto puede pedir otro dentro del
// rango; la tolerancia y el pico no se configuran. -24 es el objetivo de
// emisión más bajo en uso (ATSC A/85). Sobre -12, con el pico a -1,5 dBTP
// quedan menos de 10,5 dB entre el promedio y el pico, poco para una voz.
export const LUFS = -14
export const RANGO_LUFS = Object.freeze({minimo:-24,maximo:-12})
export const TOLERANCIA_LUFS = 1
export const PICO = -1.5
