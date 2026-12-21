# shorts-engine

Turn a short script and your voice into a checked video, in 16:9 and 9:16.

[![CI](../../actions/workflows/ci.yml/badge.svg?branch=main)](../../actions/workflows/ci.yml?query=branch%3Amain)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)

![Second card of the demo](tests/oro/win32-x64/330.png)

The demo is two cards (`ejemplos/demo/`) rendered in both formats: 12 s, 1080p, 30 fps.

## Start

Ask your coding agent:

> Help me make a video about my idea.

It follows [this guide](docs/making-a-video.md). It asks for your idea, then your voice, and renders the video.

To try it yourself, you need [Node.js](https://nodejs.org) 22+ and FFmpeg 9.1. Then run:

```sh
npm ci
npm run demo
```

The demo prints where the approved MP4 files are.

## Your own video

One folder, one script, one recording. Save your voice as `voz.wav` beside the script. First [install the package](docs/your-own-project.md).

`my-video/escenas.json`:

```json
{
  "version": 1,
  "fps": 30,
  "total": 0,
  "salidas": [
    {"id": "horizontal", "formato": "horizontal", "zonas": [
      {"nombre": "general", "arriba": 54, "derecha": 96, "abajo": 54, "izquierda": 96}
    ]},
    {"id": "vertical", "formato": "vertical", "zonas": [
      {"nombre": "general", "arriba": 200, "derecha": 140, "abajo": 400, "izquierda": 60}
    ]}
  ],
  "escenas": [
    {"id": "intro", "anim": "tarjeta",
      "parametros": {"rotulo": "01", "texto": "A square"},
      "voz": [{"toma": "shape", "frase": "A square"}]}
  ]
}
```

Word times are optional. This is the format of `my-video/palabras.json`:

```json
{
  "shape": [
    {"palabra": "A", "inicio": 24000, "fin": 36000},
    {"palabra": "square", "inicio": 43200, "fin": 72000}
  ]
}
```

Then check and render:

```sh
npx --no-install shorts-engine check my-video
npx --no-install shorts-engine render my-video
```

Recording tips and the full steps are in [Your own project](docs/your-own-project.md).

## Learn more

- [About](docs/about.md)
- [Install and run](docs/install-and-run.md)
- [Making a video with someone](docs/making-a-video.md)
- [Your own project](docs/your-own-project.md)
- [Script format](docs/script-format.md)
- [How a render works](docs/how-a-render-works.md)
- [What is checked before a render](docs/checks-before-a-render.md)
- [Using the engine from code](docs/from-code.md)
- [Compatibility](docs/compatibility.md)
- [How changes are made](docs/how-changes-are-made.md)
- [VERIFICACION.md](VERIFICACION.md), [ERRORS.md](ERRORS.md), [CONTRIBUTING.md](CONTRIBUTING.md), [CHANGELOG.md](CHANGELOG.md), [SECURITY.md](SECURITY.md)
- [License](LICENSE), [third-party notices](THIRD_PARTY_NOTICES.md)
