// El reloj es de muestras a 48 kHz. La lista de fps es cerrada: en todos, un
// cuadro dura una cantidad entera de muestras (2000, 1920, 1600, 960 y 800).
export const TASA = 48000
export const FPS = Object.freeze([24,25,30,50,60])
export const porCuadro = fps => TASA/fps
