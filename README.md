# shorts-engine

Turn a short script and your voice into a checked video, in 16:9 and 9:16.

[![CI](https://github.com/federicoomartinok/shorts-engine/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/federicoomartinok/shorts-engine/actions/workflows/ci.yml?query=branch%3Amain)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)

<img src="https://raw.githubusercontent.com/federicoomartinok/shorts-engine/main/assets/diagramas/recorrido.gif" width="700" alt="A terminal checks and renders a script into a 16:9 and a 9:16 video with highlighted captions.">

One script, two videos, made with this engine. The sample uses test tones instead of a voice. Images: NASA/GSFC/SDO and NASA GSFC/CIL/Brian Monroe.

## Start

Ask your coding agent:

> Help me make a video about my idea.

It follows [this guide](https://github.com/federicoomartinok/shorts-engine/blob/main/docs/making-a-video.md). It asks for your idea, then your voice, and renders the video.

To try it yourself, you need [Git](https://git-scm.com), [Node.js](https://nodejs.org) 22+ and [FFmpeg with libx264](https://github.com/federicoomartinok/shorts-engine/blob/main/docs/install-and-run.md#get-ffmpeg), tested with 9.1. macOS is not tested. Then run:

```sh
git clone https://github.com/federicoomartinok/shorts-engine
cd shorts-engine
npm ci
npm run demo
```

The demo prints where the approved MP4 files are. If PowerShell says running scripts is disabled, see [Run from a clone](https://github.com/federicoomartinok/shorts-engine/blob/main/docs/install-and-run.md#run-from-a-clone).

## Your own video

You need one folder, such as `my-video`, with an `escenas.json` and a `voz.wav`. Install the package and see example files in [Your own project](https://github.com/federicoomartinok/shorts-engine/blob/main/docs/your-own-project.md). Then check and render:

```sh
npx --no-install shorts-engine check my-video
npx --no-install shorts-engine render my-video
```

## Learn more

- [About](https://github.com/federicoomartinok/shorts-engine/blob/main/docs/about.md)
- [Install and run](https://github.com/federicoomartinok/shorts-engine/blob/main/docs/install-and-run.md)
- [Making a video with someone](https://github.com/federicoomartinok/shorts-engine/blob/main/docs/making-a-video.md)
- [Your own project](https://github.com/federicoomartinok/shorts-engine/blob/main/docs/your-own-project.md)
- [Script format](https://github.com/federicoomartinok/shorts-engine/blob/main/docs/script-format.md)
- [English names](https://github.com/federicoomartinok/shorts-engine/blob/main/docs/english-names.md), not released yet
- [Compatibility](https://github.com/federicoomartinok/shorts-engine/blob/main/docs/compatibility.md)
- [ERRORS.md](ERRORS.md), [CONTRIBUTING.md](https://github.com/federicoomartinok/shorts-engine/blob/main/CONTRIBUTING.md)
- [License](LICENSE), [third-party notices](THIRD_PARTY_NOTICES.md)
