# How a render works

<img src="../assets/diagramas/recorrido.svg" alt="The demo uses escenas.json and the word timings of palabras.json. Both outputs are checked before rendering. For each one, horizontal 16:9 first and then vertical 9:16, the audio is mixed at the project's volume, the frames are drawn, encoded, and the mp4 is verified. Only if both pass are both approved. A single aprobado.json names, for each output, the run in corridas/{id}/salida.mp4. If a check fails, nothing is published and the previous runs are kept." width="720">

Words in the picture: **escenas.json** is the script, **palabras.json** holds the word timings, and **aprobado.json** is the single file that says which render is the approved one. The labels inside the diagram are in Spanish.

1. The script and timings are validated, and every output is compiled to a timeline before any frame is drawn.
2. Outputs are rendered one at a time, each in its own folder. Audio is mixed to the project's volume.
3. Each candidate MP4 is decoded and verified against references from the same run: frames, audio, sync marks, format and loudness. Details and measured limits are in [VERIFICACION.md](../VERIFICACION.md).
4. Only when all outputs pass, `aprobado.json` is replaced in one step. If anything fails, it keeps naming the previous runs.

**Where the video ends up.** After `npm run demo`, read `build/demo/aprobado.json`. Its list `salidas` has, for each output, an `id` and a `corrida` (run). The video is `build/demo/<id>/corridas/<corrida>/salida.mp4`, next to `linea.json` (the timeline), `firmas.bin` (reference signatures) and `mezcla.wav` (the audio mix). `sha256` is the fingerprint of those four files. Only runs not named by `aprobado.json` are deleted, and none if it cannot be read. To keep an older version, copy it before rendering again.
