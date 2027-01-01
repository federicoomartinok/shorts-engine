# Review guide

## Serious (blocks the merge)

- The video output differs from the reference and the pull request does not explain why: pixels, frame count, duration, audio or loudness. This includes regenerated images in `tests/oro/`. Why: the video is what the engine delivers, and an unexplained difference is a change nobody decided.
- Broken color (BT.709, limited range) or broken audio and video sync. Why: the file still plays, so it can be published looking or sounding wrong.
- It breaks on Windows x64 or Linux x64: paths, line endings, process handling, a dependency without a build for one of them. Why: both are supported and users render on either.
- Third-party material without a license that allows it: a dependency, font or asset missing from `assets.json` or `THIRD_PARTY_NOTICES.md`, or with the wrong license there. Why: the repository is public and Apache-2.0, and what is published stays in its history.
- A check that stops checking: a test, limit or verification loosened, skipped or removed without a stated reason. Why: CI stays green while the protection is gone.

## Evidence

Every finding gives `file:line` and what goes wrong: the input or state, and the wrong result. If you could not reproduce it, say so.

## Skip

- What CI already checks: the tests, `npm run check` (privacy, sizes, licenses of npm packages, asset hashes, commit messages), the secret scan and the Linux/Windows comparison. Do report a change that weakens one of them.
- Generated files: `package-lock.json`, `assets/diagramas/`, `assets/diagrams/` and `build/`.

## Minor findings

At most 5 per review, the most useful ones. Style alone is not a finding.
