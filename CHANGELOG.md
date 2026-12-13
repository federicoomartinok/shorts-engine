# Cambios

## Sin publicar

- La verificación compara Y, Cb y Cr en celdas de 8×8 de todos los cuadros y el audio por banda cada 100 ms. Las referencias se procesan en flujo.
- Solo se publica el candidato de la corrida en curso.
- Se rechazan los textos sin caracteres visibles.
- Un PID reutilizado ya no bloquea el candado de render.
- `@napi-rs/canvas` pasa de 1.1.1 a 1.2.1 (Skia m158), sin cambios en los cuadros de la demo.
- Si se deniega el acceso al leer el candado, se conserva el archivo del dueño.
- En Windows, dos procesos que recuperan el mismo candado ya no terminan con `EPERM`: el segundo informa que la PC está ocupada.

## 0.1.0 - 2026-12-12

- Primera demo sintética con controles audiovisuales.
