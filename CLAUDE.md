# shorts-engine

When helping someone make a video, follow [Making a video with someone](docs/making-a-video.md).

Only what the code does not tell you. Usage is in [README.md](README.md) and [docs/](docs/); what publishing verifies is in [VERIFICACION.md](VERIFICACION.md).

## Commands

```sh
npm ci          # also installs the git hooks
npm run check   # repository rules
npm test        # whole suite, one file at a time; it renders video
npm run demo    # renders and verifies the demo
```

Rendering needs FFmpeg with `libx264` and FFprobe; [Compatibility](docs/compatibility.md) has the tested version. For a short local check run one file, such as `node --test tests/oro.test.mjs`. Why: the whole suite renders and loads the machine; CI runs all of it on Linux and Windows.

## Testing

Use [test-design](.agents/skills/test-design/SKILL.md) to choose a test and [verify](.agents/skills/verify/SKILL.md) to confirm a change.
If the engine differs from a reference, treat it as an engine bug. Ask if references conflict or one needs to change.

- Test what you changed once. The whole suite runs once, at the end, and CI is what runs it.
- Do not rerun or measure again what already passed, unless asked or a skill step requires it.
- Do what was asked and list anything else separately.
- For a bug that is hard to reproduce or a risky change, check everything you need to.

## Rules

- Merge pull requests with a merge commit, not squash or rebase. Why: each commit of the branch stays in `main`, so one topic can be bisected or reverted alone.
- The images in `tests/oro/` are the references for what the engine draws. Change them only when the new picture is intended, and explain it in the pull request. Why: a reference regenerated to make a test pass hides a change in the video.
- A pull request that touches `tests/` needs a "Test changes" section in its description. Why: a weakened test looks like a green run; `npm run check` fails in CI without the section.
- No AI co-author or "generated with" lines in commits or pull request descriptions. Why: authorship stays with the people who answer for the change; `npm run check` rejects them.

## Blocked commands

`.claude/settings.json` denies some calls. Do not work around a denial; ask the person you work for.

- Reading `.env` files. Why: they hold credentials, and nothing here needs them.
- `git reset --hard`, `git clean`, `git checkout --`, `git restore`, `git stash drop`. Why: they discard work that may exist nowhere else, and the stash is shared between worktrees.
- Force push. Why: it rewrites commits others may already have reviewed or built on.
- `gh pr merge`. Why: merging comes after review and is not done by the author of the change.
- Committing with the hooks skipped. Why: the hooks stop private data and AI trailers before they reach history.

The rules match the text of a command, so another spelling gets through: they catch mistakes and are not a security boundary.
