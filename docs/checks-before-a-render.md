# What is checked before a render

- **The script:** schema, repeated ids, words that do not match their `frase`, a voice that does not fit the scene (`VOZ_NO_ENTRA`), a scene without voice and without `ventana` (`VENTANA_FALTA`), and a repeated take (`TOMA_REPETIDA`).
- **The font:** every character of every text must exist in the font, the bundled one or your own (`estilo.letra`), or you get `GLIFO_FALTA`.
- **The drawing:** all text goes through one function. The engine checks that what is drawn is what the script declares, at the same scale on both axes, and that each text is visible in the composed image (`TEXTO_NO_SE_VE`). It samples visibility after entry, at 25 %, 50 % and 75 %, on the last visible frame and when other layers change. A change between samples can go unnoticed.
- **Modules are trusted code.** The check intercepts text calls, even on another canvas. If a module pastes already-drawn text as an image from a canvas outside that control, the engine does not detect it.
