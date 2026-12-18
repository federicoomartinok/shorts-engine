# shorts-engine

Only what the code does not tell you. Usage is in [README.md](README.md); what publishing verifies is in [VERIFICACION.md](VERIFICACION.md).

## Commands

```sh
npm ci          # also installs the git hooks
npm run check   # repository rules
npm test        # whole suite, one file at a time; it renders video
npm run demo    # renders and verifies the demo
```

Rendering needs FFmpeg and FFprobe 9.1 with `libx264`. For a short local check run one file, such as `node --test tests/oro.test.mjs`. Why: the whole suite renders and loads the machine; CI runs all of it on Linux and Windows.

To confirm that a change works, follow the `verify` skill (`.claude/skills/verify/SKILL.md`).

## Rules

- Merge pull requests with a merge commit, not squash or rebase. Why: each commit of the branch stays in `main`, so one topic can be bisected or reverted alone.
- The images in `tests/oro/` are the references for what the engine draws. Change them only when the new picture is intended, and explain it in the pull request. Why: a reference regenerated to make a test pass hides a change in the video.
- A pull request that touches `tests/` needs a "Test changes" section in its description. Why: a weakened test looks like a green run; `npm run check` fails in CI without the section.
- No AI co-author or "generated with" lines in commits or pull request descriptions. Why: authorship stays with the people who answer for the change; `npm run check` rejects them.
