# About shorts-engine

A programmatic video render engine for Shorts and long videos: one script, rendered as 16:9 and 9:16, checked before anything is published.

- **What it does:** reads a script (`escenas.json`) and your voice recordings (or the timing of each spoken word, `palabras.json`), and renders one MP4 per output, for example horizontal 1920×1080 and vertical 1080×1920. It was built for long videos, so it is not only for Shorts.
- **Who it is for:** programs and people that need a repeatable video render.
- **Checked, not trusted:** each candidate video is decoded and compared with what the engine composed. Nothing is published unless every output passes.
- **Tested on:** Windows x64 and Linux x64. No graphics card is needed. Encoding is done in software (`libx264`).

> **Early:** to make a video with your own voice, see [Your own project](your-own-project.md). Without recordings, the sound is test tones made from the word timings.

## More

- [How a render works](how-a-render-works.md)
- [What is checked before a render](checks-before-a-render.md)
- [Using the engine from code](from-code.md)
