# shorts-engine

Turn a short script and your voice into a checked video, in 16:9 and 9:16.

[![CI](https://github.com/federicoomartinok/shorts-engine/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/federicoomartinok/shorts-engine/actions/workflows/ci.yml?query=branch%3Amain)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)

<img src="assets/diagramas/recorrido.gif" width="700" alt="A terminal next to two videos. shorts-engine check my-video ends with Check passed. shorts-engine render my-video encodes and verifies the horizontal and the vertical video. Next to it plays a video about a probe that flew through the atmosphere of the Sun: the same scenes in 16:9 and 9:16, side by side, with the spoken word highlighted in the captions and a large 1,700 °F.">

One script, two videos, made with this engine. The sample uses test tones instead of a voice. Images: NASA/GSFC/SDO and NASA GSFC/CIL/Brian Monroe.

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
