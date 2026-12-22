# Compatibility

| System | Status |
|---|---|
| Windows x64 | tested in CI, FFmpeg 9.1 |
| Linux x64 | tested in CI, FFmpeg 9.1 |
| Graphics card | not needed: software encoding with `libx264` |

Node 22 or newer; CI uses 26. FFmpeg must include `libx264`: without it, nothing renders. The engine is tested with FFmpeg and FFprobe 9.1. For other or unreadable versions, `entorno` and `renderizar` send `VERSION_NO_PROBADA` to `alAvisar` and continue.

While the version is 0.x, the format of `escenas.json` may change between versions.
