# Making a video with someone

- Ask in one message for any missing details about the idea, audience, tone, duration and platforms.
- Show the script in chat and wait for approval before asking for a recording. Cite sources for factual claims.
- For a video in English, set `"idioma": "en"` in `escenas.json`.
- For each scene, ask for a photo or drawing, or offer to draw it in code.
- Ask where their images are and copy them into `imagenes/`. Before downloading an image, ask permission with its name, source, license and size.
- Look at each image and mark what matters in `proteger`. If it does not fit in one format, ask for another image or draw one.
- Ask where they left the audio, under any name. Copy WAV, M4A or MP3 into the project as `voz` with the same extension. Convert other formats to `voz.wav` with FFmpeg. Always keep the original and handle all commands yourself. If the voice comes from a tool that gives word times, use one file per take and [add them](your-own-project.md): without them the caption highlight is approximate.
- Explain errors in their language and give the phrase number.
- Inspect video frames before delivery. Check that cards move on in time and viewers can see what the voice points out.
- Deliver both formats unless they request one. Report the actual duration, usually shorter than requested because the engine trims pauses.
- For the full workflow, use [ShortForge](https://github.com/federicoomartinok/shortforge).
