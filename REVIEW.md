# Review guide

## Serious (blocks the merge)

- The video output differs from the reference and the pull request does not explain why: pixels, frame count, duration, audio or loudness. This includes regenerated images in `tests/oro/`.
- Broken color (BT.709, limited range) or broken audio and video sync.
- It breaks on Windows x64 or Linux x64: paths, line endings, process handling, a dependency without a build for one of them.
- Third-party material without a license that allows it: a dependency, font or asset missing from `assets.json` or `THIRD_PARTY_NOTICES.md`, or with the wrong license there.
- A check that stops checking: a test, limit or verification loosened, skipped or removed without a stated reason.

## Evidence

Every finding gives `file:line` and what goes wrong: the input or state, and the wrong result. If you could not reproduce it, say so.

## Skip

- What CI already checks: the tests, `npm run check` (privacy, sizes, licenses of npm packages, asset hashes, commit messages), the secret scan and the Linux/Windows comparison. Do report a change that weakens one of them.
- Generated files: `package-lock.json`, `assets/diagramas/` and `build/`.

## Minor findings

At most 5 per review, the most useful ones. Style alone is not a finding.
