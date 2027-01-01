# Changelog

## 0.5.0 - 2027-01-02

### Changes

The same script can look different from 0.4.0: a low picture with captions, a long vertical title and the zoom punch on a still image. In the comparisons made for these changes, no script that passed with 0.4.0 was newly rejected.

- A picture lower than the frame is no longer put under the captions with more than a third of it past the safe area or the credit when the engine has another place for it. Vertical scripts with captions can render differently, `imagen` and `dato` alike, with the captions at any height, not only the default, and with one-line titles too: the picture moves up, and in some of them the title or the number moves with it. In a scene with two shots, the second picture is then placed again and can move too, also down and past that limit, even if it was well placed before. They stay as they were when the picture already started above the bottom of the captions, when a third of it or less was past that limit, without captions and with `proteger`. No horizontal script and no script without a title changed in the comparison made for this fix.
- In vertical, a title over an image or a clip that would come out smaller than the captions now takes up to five lines, at most at caption size, so it can look larger and taller and a low picture can sit elsewhere. Where more lines would fail the check (for example next to a `proteger` region) or would leave a low picture under the captions with more than a third of it past the safe area or the credit, it keeps fewer, down to the three of before. A taller title can leave less room above the captions, so that they sit over a low picture. A longer title is kept only if it passes the layout checks, and in the comparisons made for this change nothing that passed was rejected and nothing rejected was accepted. Horizontal is unchanged: there a title only goes under caption size past about 100 characters.
- A correct video with a still image and `"transicion": "golpe"` is no longer rejected with `IMAGEN_ORDEN` because of a step of the zoom that barely changes the picture. One frame of each `golpe` on a still image, in a scene without `movimiento`, is now a key frame: the later one of the two compared frames that differ the least. It is usually near the end of the zoom in detailed images and can be in the middle in smooth or low-contrast ones. It adds up to a few hundred KB per `golpe` and can change the sharpness at that frame, also in videos that were already approved. Finding that frame draws the zoom before encoding and adds time: about 5 s for 12 zooms at 60 fps with 9-megapixel images. Videos without `golpe` on a still image are encoded as before.
- Some repeated frames near the end of that zoom passed at 60 fps and are now rejected. The limits are the same.
- `REGION_TAPADA` on a title, or on the question of `cierre`, now names only what the engine tried and that passes the layout checks: a value of `lugar` or removing it, a shorter title with its length, and `velocidad` 1 for a moving region. If none passes it says to move the region off the text or use another image. A shorter title is not tried where the title stands in for captions.
- The final MP4 has its index (the `moov` atom) before the media data, as [YouTube asks for uploads](https://support.google.com/youtube/answer/1722171). The picture, the sound and the encoder settings do not change. FFmpeg rewrites the file once at the end of encoding and reports no progress meanwhile, so a large video on a slow disk may need a higher `MOTOR_PLAZO_MS`; the extra time was not measured on large files.

### Fixed

- A number that counts up in `dato` is no longer refused with `TEXTO_DESBORDA` when it fits without counting. Some steps of the count reached past the safe area. Such a step now moves inside, by at most 2% of the letter size; if that is not enough, the letters of the whole count are smaller, and only at the smallest allowed size does a step move farther. How far and how much smaller depends on the font. Largest move measured: 5 px with the default font, 4 with Arial, 6 with Georgia bold italic and 6 with Impact. Largest reduction measured: 2.8%, 5.9%, 15.6% and 16.9%. Scripts that passed before look the same. A count can still be refused when one of its steps is wider than the safe area at the smallest letter size, which was only seen in Impact with suffixes of 13 characters or more.

### Known issues

- The known issue of 0.4.0, a low picture that ends up below the captions and mostly outside the safe area while `check` passes, is only partly solved. The case reported there, with a large title and `lugar` `arriba`, is fixed. It can still happen when the engine has no other place for the picture, mostly with the captions moved with `estilo.lugar`: under a three-line title with `lugar` `centro` or `abajo`, in a scene with two shots, or in a `dato` with any `lugar`, and `check` does not reject it. A picture can also still end up past the safe area under the captions by a third of its height or less.
- The `IMAGEN_ORDEN` limitation listed in 0.3.0 is addressed for `"transicion": "golpe"` on a still image. A clip with `golpe`, and a text that comes in after the zoom, get no key frame and were not measured.

## 0.4.0 - 2026-12-29

### Breaking changes

A script that passed with 0.3.0 can now be rejected:

- `REGION_TAPADA`: a title, or the question of `cierre`, with `destacado` that used to come out small is now larger and takes more height, so it can reach the `proteger` region of an image or a clip. Moving the title with `lugar`, leaving `lugar` out or using a region that the title does not reach can work.
- `REGION_FUERA`: with `"modo": "llena"`, the engine places the picture around that larger title, and the `proteger` region can end up outside the safe area, together with `REGION_TAPADA`. A smaller region or `"modo": "entera"` can work.
- `TEXTO_SOBRE_BORDE`: over an image lower than the frame, that larger title can sit across its edge or too close to it, also without `proteger`. `"modo": "llena"` (with `proteger` or `centro`) can work, and so can cropping with `recorte` so the image fills the frame; with `proteger`, the region must also stay clear of the title and inside the safe area. Without captions, `lugar` `centro` or `abajo` can work too.

### Changes

- Checking a script with clips is much faster: each clip is read once per pass instead of being opened again for almost every frame looked at, and clips are inspected up to four at a time. What is checked is the same, and with several texts failing the error reported is the same; if reading a clip also fails, that error may be reported first.
- A title with `destacado` no longer comes out tiny. The highlighted words get lines of their own only while the letters are at least 0.8 of the size the title would have without that; otherwise the title wraps as usual and those words keep their colour. Some highlighted titles now look bigger and wrap differently than before.
- `ORDEN_SIN_VERIFICAR` no longer counts the parts where the image limits (`IMAGEN_DETALLE`) would reject anyway any frame of the scene shown three or more frames from its place, up to 30 frames away (24 at 24 fps, 25 at 25), so the warning and `orden` in the render report list fewer seconds. What is rejected does not change.

### Known issues

- In vertical, with captions, a picture lower than the frame and a large title whose `lugar` is written as `arriba`, the picture can end up below the captions, mostly outside the safe area, and `check` does not reject it (seen with a 1920 × 1080 image and three-line titles of 104 and 70 px). Leaving out `lugar`, so the engine places the title and the picture together, avoided it in these cases. 0.3.0 already does this with large titles; now more highlighted titles are large enough for it to happen.

## 0.3.0 - 2026-12-27

### Breaking changes

A script that passed with 0.2.0 can now be rejected:

- `DECIMALES_DE_MAS`: the `valor` of a `dato` is a number with more than 3 decimal places and no `decimales`. Round `valor`, or set `decimales` from 0 to 3.
- `TEXTO_DESBORDA`: a number now shows its decimals, so a `valor` such as 12.345 without `decimales` and with a long `sufijo` may no longer fit. With `"decimales": 0` it looks as before.
- `CLIP_CORTO`: a shot needs one frame more than its clip has. Before, the last frame was held without asking. The error gives the time where the shot ends, so it says how much is missing. Set `"final": "congelar"`, start the shot earlier with `inicio`, make it shorter or lower `velocidad`.
- `TEXTO_SOBRE_BORDE`: a text sits across the edge of an image or clip that is lower than the frame, or less than 30 px from that edge. Things to try: crop with `recorte` so the picture is taller, use `"modo": "llena"`, or move the text with `lugar` or `estilo.lugar`.
- `SOLAPE`: with a picture lower than the frame and captions moved up with `estilo.lugar`, the captions and the title or number may no longer both fit. Change `estilo.lugar`, shorten the text or use `"modo": "llena"`.
- `BLOQUE_NO_ENTRA` or `TEXTO_DESBORDA`: with unequal side margins, text is now centered on the frame and has less width, so a long title, the `opciones` of `cierre` or a caption with a very long word that fit before may not fit. Shorten it or make the side margins more even.
- `REGION_TAPADA`: with unequal side margins, text centered on the frame can now cover the `proteger` region. Move or shorten the text, use a smaller region or use another image.
- `TEXTO_DESBORDA` or `BLOQUE_NO_ENTRA`: there is more room between the texts of one block, so a `tarjeta` with a label or a `dato` with a detail that only just fitted may be refused. Shorten the text or give the safe area more height.
- `RITMOS_DISTINTOS` or `CORTES_DUDOSOS`: in one recording of the whole script, numbers and units now count as they are read when the engine looks for the cuts, so a recording with numbers may be rejected. Some recordings that failed before now pass. Record one file per take.

### Changes

The same script can look or sound different:

- Text is now centered on the frame, not on the safe area. With unequal side margins the text uses the room left on both sides of the middle, so long titles and captions may wrap or shrink a little more than before.
- An image or clip that is lower than the frame is no longer fixed in the middle: the engine places it together with the texts, 60 px above the captions, with the title or the number right above or below it.
- The number in `dato` now comes in when the voice says it and leaves when the voice moves on, so it no longer shares the screen with the captions. If the voice says the number again later, that time goes in the captions. `en` still sets when it comes in, and the new `dura: "escena"` keeps it until the end of the scene. If the voice moves on in less than 0.6 s you get the warning `NUMERO_CON_SUBTITULOS`. With `contar`, the count starts 0.5 s before the number is said.
- A number in `dato` without `decimales` now shows the decimals of its `valor`, up to 3. Before, `3.8` showed as `4`.
- Texts of one block have more room between them: 28 px between the number in `dato` and its detail (18 px before), and between the label and the text of `tarjeta` (26 px before). In texts already limited by height, some letters come out a little smaller: at worst the number or value of `dato` goes from 258 to 248 px (10 px), and the text of `tarjeta` from 158 to 156 px (2 px).
- A title that has the whole sentence the voice is saying now stays until the voice finishes it, if that is within twice its `dura`, also when the voice pauses in the middle. Before, it could leave mid-sentence and the rest showed again as a caption.
- Automatic captions no longer leave a word alone when it can join the caption next to it: that caption can take two lines, at the same size. If the second line does not fit in the layout, the scene keeps the word alone.
- In `cierre`, the captions no longer repeat the question when the voice says it from its first word up to a question mark while it is on screen.
- Word times in `palabras.json` are now corrected with the recording next to a pause: the word after it starts where the voice comes back. Before, a late time from an alignment tool highlighted that word late.
- Estimated word times now count a number, `%`, `$`, `°C` or `km` as the words it is read as, in Spanish or English. Before, words around a number written in digits could be highlighted too early or too late.
- Background music now comes in over 0.3 s instead of starting at once. Change it with `audio.musica.entrada`; 0 starts it as before.
- When a song that ends with a fade-out repeats, the repeats skip the fade-out, so the music no longer drops at each join.

### New

- `chequear` and the `informe` of `renderizar` now include `composicion`: the box, size and time of every text and image, to measure a layout without looking at the video.
- New warning `MUSICA_REPITE_MUCHO` when the music is so short that it repeats more often than every 4 s.

### Fixed

- The links and the picture in the README that comes with the package now work. Some pointed to files that are not in the package.
- An error while reading a clip now names the clip and the scene.
- When FFmpeg stops answering while it reads a clip, the engine now ends with `PLAZO_VENCIDO`. Before, the check crashed with a `TypeError` and left FFmpeg running, and the render blamed video encoding.
- For work on this repository: `.claude/settings.json` also stops an agent from discarding file changes through `git -C`.

### Known limitations

- The only transition is the zoom punch. There are no crossfades or wipes.
- The sound of a video clip is not used.
- The text style is one for the whole video. It cannot change from scene to scene.
- It does not write the script or make a voice.
- It does not recognize speech. Word times are estimated unless you write them, so check the subtitles.
- Only Windows x64 and Linux x64 are tested.
- With sustained music, a silence of about 9 s inside one take can make a good video fail with `FRASE_AMBIGUA`. To avoid it, split that take in two at the silence and set the gap with `pausa` on the first one (432000 is 9 s): the check only listens inside each take.
- A correct video with a still image (no `movimiento`) can be rejected every time with `IMAGEN_ORDEN`. It was seen at the end of `"transicion": "golpe"`, where the image almost stops. Keeping `movimiento` on the image, which needs `"modo": "llena"`, avoided it. See [issue 89](https://github.com/federicoomartinok/shorts-engine/issues/89).

## 0.2.0 - 2026-12-24

This is the first published version: a GitHub release with the package attached. It is not on npm.

With this version you can:

- Write a short script (`escenas.json`) with text cards or your own photos and drawings.
- Show a large number or fact over a photo or a clip, and close with a question and two options.
- Choose the font, colors and size of the text for the whole video.
- Credit the source of a photo with a small line at the bottom.
- Move a photo slowly while it is on screen: zoom in, zoom out or travel across it.
- Use your own video clips as the background of a scene, cropped for each format, and cut between several shots in one scene.
- Mark a cut with a short zoom punch on the incoming shot.
- Record your voice, in one file or one file per take.
- Get a horizontal 16:9 video and a vertical 9:16 video with subtitles that highlight each word as it is said, and a true or false stamp and score if you want them.
- Check the project before rendering. A video is only approved after the finished file is verified.
- Add background music from your own WAV, M4A or MP3 file. It plays quietly under the voice and rises in pauses of 1.5 s or more.
- Use it from the command line or from JavaScript.

Not yet:

- The only transition is the zoom punch. There are no crossfades or wipes.
- The sound of a video clip is not used.
- The text style is one for the whole video. It cannot change from scene to scene.
- It does not write the script or make a voice.
- It does not recognize speech. Word times are estimated unless you write them, so check the subtitles.
- Only Windows x64 and Linux x64 are tested.

Known limitations:

- With sustained music, a silence of about 9 s inside one take can make a good video fail with `FRASE_AMBIGUA`. To avoid it, split that take in two at the silence and set the gap with `pausa` on the first one (432000 is 9 s): the check only listens inside each take.

You need Node 22 or newer and FFmpeg with `libx264`; 9.1 is the tested version. While the version is 0.x, the script format may change between versions.

### All changes

- Text has a new look, without a box: heavy letters with a dark outline and one accent color. Captions show two or three words and highlight the one being said. A new `estilo` block changes the font, colors, size, caption position, entrance and highlight of the whole video, and `destacado` colors part of a title. `placa` no longer exists; remove it from your script.

- A title over an image or a clip leaves before the first caption, after 2 s at most. What the voice says gets no caption while the title or the number of a `dato` shows those same words; everything else does. `estilo.titulo` changes how long the title stays.

- Captions stay at one height in the whole video: 62 % of the frame in vertical and 78 % in horizontal, or the number in `estilo.lugar`. They avoid ending on an article, a preposition or another word that needs the next one.

- `anim: "cierre"` closes a video with a question, two options that come in one at a time and an optional hint, over a photo or a clip.

- `anim: "dato"` shows a label, a large value and a detail over a photo or a clip. `contar` makes a number count up to its value. `imagen` and `dato` take an optional `fuente`, a credit line at the bottom.

- An image with `"modo": "llena"` can zoom in, zoom out or travel with `movimiento`, also as one of the `planos`. New codes `MOVIMIENTO_SIN_LLENA` and `MOVIMIENTO_EN_CLIP`.

- Videos with large letters that come in quickly no longer fail with `IMAGEN_DETALLE`. The engine now encodes without x264's deblocking filter, which blurred those edges while they moved.

- `"transicion": "golpe"` on a shot starts it slightly enlarged and settles it in 0.3 s: a hard cut with a short zoom punch.

- Background music no longer covers the voice when a quiet song turns loud, in a pause or under the words: any second more than 3 dB over the level you asked for is turned down smoothly. When a song repeats, the silence at its start is skipped.

- Add background music with `musica.wav`, `musica.m4a` or `musica.mp3` beside `escenas.json`, or pass `musica` to the API. It stays under the voice, rises in pauses of 1.5 s or more, repeats if it is short and fades out at the end. Adjust it with `audio.musica`.

- A scene can use video clips as its background, and several shots one after another: `clip`, `inicio`, `velocidad`, `final`, `recorte`, `centro` and `planos` in the `imagen` module. Clips go in `clips/` or in the `clips` option and need FFmpeg; their sound is not used. HDR clips are rejected with `CLIP_HDR`. `ORDEN_SIN_VERIFICAR` is now one warning per output, with the total seconds.

- The frame order check has its own rule for scenes with movement. The render report adds `orden`, with what was compared in each of those scenes, the parts where order could not be checked, and how long a freeze or delay could pass in each part. The command prints it, and `ORDEN_SIN_VERIFICAR` warns about those parts.

- `"idioma": "en"` in `escenas.json` draws TRUE, FALSE and SCORE. Without it, videos keep CIERTO, FALSO and PUNTOS. The demo is now in English.

- `SOLAPE` now says which text to shorten, what it overlaps and about how many characters fit, when there is one you can change.

- A slow computer no longer stops a healthy render with `PLAZO_VENCIDO` while FFmpeg waits for more frames. The error for a tab or a line break in a title or label now says to replace it with a space.

- MP3 recordings below 32 kHz written by FFmpeg are no longer placed up to 66 ms late. An `--out` that runs through a file now says which file. `check` rejects spaces the font cannot draw, such as U+3000. The first failed render of a new folder no longer warns about the approval file. The `loudnorm` event reports the peak of the final mix.

- `anim: "imagen"` can fill the frame with `"modo": "llena"`, keep the part marked in `proteger` visible and use another image per format with `vertical` and `horizontal`.

- Existing projects using `subtitulos.palabras` may see different subtitle breaks to avoid leaving short words at the end of a block.

- Use `anim: "imagen"` to show a whole photo or drawing with an optional title and readable subtitles in either format.

- Record your script in one `voz.wav`, `voz.m4a` or `voz.mp3` beside `escenas.json`, or pass `grabacion` to the API. Leave a second between phrases. Unclear cuts stop the render. With separate recordings, written timings that cut off speech or run past the file now raise an error.

- A spoken phrase slightly longer than 6 s no longer fails with a false `FRASE_AMBIGUA`: the check now splits it into equal pieces.

- The video uses your recorded voice: put one `.wav`, `.m4a` or `.mp3` per take in `<folder>/voz/`, or pass `voces` to `chequear` and `renderizar`. `palabras.json` becomes optional; missing word times are estimated from the pauses, the letters and the punctuation. With recordings, `check` needs FFmpeg.

- Measure the normalized mix and adjust gain with peak limiting when loudness misses the target by more than 0.3 LU. Unmeasurable audio and mixes still outside the 1 LU tolerance now fail before encoding.

- The package installs a `shorts-engine` command: `check <folder>` validates the project, and `render <folder>` renders them into `<folder>/build` or `--out`. New codes `CARPETA_FALTA`, `ARCHIVO_FALTA`, `JSON_INVALIDO` and `DESTINO_ES_ARCHIVO`. Without recordings, the sound is test tones.

- Encode mono AAC in ABR mode (`-aac_rc abr`). The default FFmpeg 9.1 mode can hang after silence, and the fast coder the engine used to avoid that clipped loud low voices, so videos failed with `AUDIO_BANDA`. FFmpeg builds without `aac_rc` use their normal AAC coder, which was not measured.

- Runtime errors include stable codes and English guidance. Cancellation consistently reports `CANCELADO` with the original reason. The engine is tested with FFmpeg and FFprobe 9.1. Other or unreadable versions trigger a warning and execution continues.

- Script and layout errors now carry stable codes, English guidance and ordered diagnostics. `alAvisar` now receives a single `{codigo, mensaje, ingles}` object.

- Checks and renders now copy both inputs before validation. Uncopyable values such as functions raise `ENTRADA_NO_COPIABLE`.
- A slow progress callback can finish after the child exits without triggering the inactivity timeout.
- Ctrl+C stops the demo immediately during checks. After checks it cancels with cleanup and exit code 130.

- The package exposes `chequear`, `renderizar`, `entorno` and `VERSION` from any working directory. Library calls accept progress and warning callbacks, cancellation and per-call tool settings. The demo handles console output and process signals.

- Peak memory during visibility checks no longer grows with the total volume of pixel data read across all scenes. `compilar` is now asynchronous.
- The format of `escenas.json` changed (version 1). `rotulo` and `texto` move to `parametros`, required in every scene and validated by the schema of the animation named by `anim`. `linea.json` holds the resolved parameters and the module version.
- Animations are registered in `src/modulos.mjs`. A module marks its instants with `ancla: true`; `veredicto.en` uses the same type and also accepts seconds and `fin`.
- Anchors and emphasis of lone punctuation, such as a dash, are rejected.
- The format of `escenas.json` changed (version 1). The required `voz` list replaces the scene fields `toma`, `frase` and `pausa`. It accepts several takes or silence. In `linea.json` the voice is stored per take and the subtitles only describe what is visible.
- Anchors can select a take. Hand-written blocks exclude trimmed words and warn if they fall far from the voice. Leading dots in `.NET` and `.5` are told apart, and anchors and emphasis of lone punctuation are rejected.

- The MP4 stores its exact duration even when it is not a whole number of milliseconds; with FFmpeg 8 those videos were rejected.
- The documentation shows the engine's flow in an animated diagram (`npm run diagrama`).
- `fps` accepts 24, 25, 30, 50 and 60. A motion lasts the same in seconds at all five, and the allowed audio drift is one frame, capped at 1600 samples.
- A scene without `ventana` lasts its voice plus its pause, in samples; before, it was padded up to a frame. Only the last one is padded.
- `audio.lufs` sets the project's loudness target, from -24 to -12 (-14 by default). The tolerance and the peak do not change.
- A scene's phrase and its take are compared in the same Unicode form (NFC).
- All text is drawn with a single function and with its id. Before rendering, the engine checks that what is painted is what is declared, at the same scale on both axes, and that each text is visible in the composed image (`TEXTO_NO_SE_VE`).
- Each scene can request `subtitulos`: groups by number of words and pauses, or hand-written blocks with their times, with highlighted words (`enfasis`). Without that, they stay word by word.
- A trailing stretch of digital silence no longer produces a false offset or hides the offset of the audible part.
- An offset that the four-sample search cannot see is reported with its real value in this way: the candidate is always recomputed with every sample and, if it then correlates at 0.9 or less, the whole phrase is measured one sample at a time. Two equal impulses do not give a false match at zero; a long run of evenly spaced equal impulses still can.
- Nothing is published if an already-verified file changed before the indicator is replaced.
- If the indicator does not name an existing run of an output, no run of that output is deleted.

- `escenas.json` declares `version`, `fps` and `salidas` with their format and their zones. Each output has its own folder, master and verification (`build/demo/<id>/` in the demo).
- Each scene lasts as long as its takes and pauses, or a `ventana` in samples; the number of scenes is free.
- Each format has its own composition, with a minimum text size and safe area.
- Sync bursts and marks are checked only in the demo; the rest of the verification comes from `linea.json`.
- The verification compares Y, Cb and Cr in 8×8 cells of every frame and the audio per band every 100 ms. The references are processed as a stream.
- They are published together: a single `aprobado.json` (`build/demo/aprobado.json` in the demo) names the run of each output and the SHA-256 of its video, timeline, signatures and mix, and it is changed in one replacement after all of them are verified. Without a readable indicator, no run is deleted. The demo prints the approved paths.
- Only the candidate of the current run is published.
- A pixel with an aspect ratio other than 1:1 is rejected, as are metadata that rotate, mirror, crop or project the image.
- A candidate that changed while it was being verified is not published.
- A word that does not make it into a frame is shown next to its neighbor, with its whole voice; if it has no neighbor, or if there is no video left where to say it, it is rejected with `PALABRA_SIN_CUADRO`. `recortarVoz` only removes what falls outside the window.
- The vertical line spacing opens when the ink of two lines would touch, and the composition is rejected if two lines of the same text overlap.
- Texts without visible characters are rejected.
- A reused PID no longer blocks the render lock. If Windows does not allow querying when the process was born, the lock is respected and reported busy while that process lives.
- `@napi-rs/canvas` goes from 1.1.1 to 1.2.1 (Skia m158), with no changes in the demo frames.
- If access is denied while reading the lock, the owner's file is kept.
- On Windows, two processes reclaiming the same lock no longer end with `EPERM`: the second reports that the PC is busy.

## 0.1.0 - 2026-12-12

- First synthetic demo with audiovisual checks.
