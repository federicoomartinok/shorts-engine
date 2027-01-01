# Install and run

Needs [Node.js](https://nodejs.org) 22+, plus FFmpeg with `libx264` and FFprobe, on your `PATH` or named in `MOTOR_FFMPEG` and `MOTOR_FFPROBE`. [Compatibility](compatibility.md) says which versions work. macOS is not tested. The audio is AAC at 192 kbit/s in ABR mode (`-aac_rc abr`). In FFmpeg 9.1 the default mode can hang after digital silence in mono audio, and the fast coder clips loud low voices; ABR did neither in our measurements. If your FFmpeg does not list `aac_rc`, the engine uses its normal AAC coder; those versions were not measured, and the verification and the timeout still apply. The engine does not ship or install FFmpeg.

## Get FFmpeg

Each download below includes FFmpeg, FFprobe and `libx264`. Versions were read on 2026-12-21 and change over time.

**Windows x64.** Run this, then open a new terminal:

```sh
winget install --id Gyan.FFmpeg --exact
```

It installs the full build from [gyan.dev](https://www.gyan.dev/ffmpeg/builds/), version 9.1.

**Linux x64.** From [BtbN's releases](https://github.com/BtbN/FFmpeg-Builds/releases), download `ffmpeg-n9.1-latest-linux64-gpl-9.1.tar.xz`. It needs glibc 2.28 or newer. Take a `gpl` file: the `lgpl` ones lack `libx264`. In the folder with the download, run these, then open a new terminal:

```sh
mkdir -p "$HOME/ffmpeg"
tar -xf ffmpeg-n9.1-latest-linux64-gpl-9.1.tar.xz -C "$HOME/ffmpeg" --strip-components=1
echo 'export PATH="$HOME/ffmpeg/bin:$PATH"' >> "$HOME/.bashrc"
```

`sudo apt install ffmpeg` also includes `libx264`, but gives an older version: 7.1 on Debian 13, 6.1 on Ubuntu 24.04 and 8.0 on Ubuntu 26.04. Those were not tested with the engine.

[ffmpeg.org](https://ffmpeg.org/download.html) links to gyan.dev, BtbN and the Linux packages.

**Check it.** The first two commands print the version. The third must start with `Encoder libx264`:

```sh
ffmpeg -version
ffprobe -version
ffmpeg -hide_banner -h encoder=libx264
```

## Run from a clone

```sh
git clone https://github.com/federicoomartinok/shorts-engine
cd shorts-engine
npm ci
npm test
npm run demo
```

If PowerShell says `running scripts is disabled on this system`, type `npm.cmd` instead of `npm` (`npm.cmd ci`, `npm.cmd run demo`) and `npx.cmd` instead of `npx`.

| Script | What it does |
|---|---|
| `npm run demo` | renders and verifies the demo, then prints the approved MP4 paths |
| `npm test` | runs the whole test suite (one file at a time) |
| `npm run check` | repository rules: privacy, file sizes, licenses, asset hashes, commit messages |
| `npm run diagrama` | rebuilds the diagram above from `scripts/diagrama.mjs` |
| `npm run gif -- <folder>` | renders `ejemplos/nasa` and rebuilds the README GIF; needs FFmpeg, the Cascadia Mono font and the two NASA files named in `scripts/gif.mjs` |

During the initial checks, Ctrl+C stops the demo immediately, before it holds a lock. After the checks, the demo cancels work, releases its lock and exits with code 130. CI sends SIGINT on Linux. On Windows, Node cannot send a console Ctrl+C with `process.kill`, so the test emits the SIGINT event in the demo process.

Each process has an inactivity timeout of 30 s; change it in milliseconds with `MOTOR_PLAZO_MS`. While reading a clip, it starts again with each block of data FFmpeg delivers. While encoding, the frames FFmpeg accepts also count as activity, up to 46 since its output last moved, so a slow computer only has to draw each frame within that time. At the end of encoding the file is rewritten once without reporting progress, so for large videos on slow disks raise `MOTOR_PLAZO_MS`. The render runs at low priority and needs about 1 GB of free memory. If the demo or the `shorts-engine` command stops, the exit code says why: `2` for a missing FFmpeg or encoder (`ENTORNO`, `CODIFICADOR`), `3` for a PC problem such as low memory, `130` for cancellation, `1` for anything else.
