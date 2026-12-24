# shorts-engine

Turn a short script and your voice into a checked video, in 16:9 and 9:16.

[![CI](../../actions/workflows/ci.yml/badge.svg?branch=main)](../../actions/workflows/ci.yml?query=branch%3Amain)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)

![How a video is made, in five steps. 1: your script, with the text on screen and the spoken phrase, and your recording. 2: the check before rendering, which ends with Check passed. 3: each format is rendered, 16:9 and then 9:16. 4: each video is checked for picture, sound, sync and loudness. 5: two approved videos, 16:9 and 9:16. The frames come from a video made with the engine about a probe that flew through the atmosphere of the Sun, with test tones instead of a voice. Images: NASA/GSFC/SDO and NASA GSFC/CIL/Brian Monroe.](assets/diagramas/recorrido.gif)

The demo is two cards (`ejemplos/demo/`) rendered in both formats: 12 s, 1080p, 30 fps.

## Start

Ask your coding agent:

> Help me make a video about my idea.

It follows [this guide](docs/making-a-video.md). It asks for your idea, then your voice, and renders the video.

To try it yourself, you need [Git](https://git-scm.com), [Node.js](https://nodejs.org) 22+ and [FFmpeg with libx264](docs/install-and-run.md#get-ffmpeg), tested with 9.1. Then run:

```sh
git clone https://github.com/federicoomartinok/shorts-engine
cd shorts-engine
npm ci
npm run demo
```

The demo prints where the approved MP4 files are. If PowerShell says running scripts is disabled, see [Run from a clone](docs/install-and-run.md#run-from-a-clone).

## Your own video

You need one folder, such as `my-video`, with an `escenas.json` and a `voz.wav`. Install the package and see example files in [Your own project](docs/your-own-project.md). Then check and render:

```sh
npx --no-install shorts-engine check my-video
npx --no-install shorts-engine render my-video
```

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
