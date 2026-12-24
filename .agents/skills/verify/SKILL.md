---
name: verify
description: Confirm that a change in shorts-engine works by running the project from a clean clone, without screen or sound. Use after changing code, references or dependencies, before reporting the change as done.
---

# Verify a change

Needs Node 22+ and FFmpeg with `libx264` (see [docs/install-and-run.md](../../../docs/install-and-run.md)). Nothing opens a window or plays sound: the demo only writes files. It renders two 12 s videos at low priority.

The clone holds only committed work, so commit first. Run each block whole, from the repository (POSIX shell). Each one is a subshell where every step ends in `|| exit 1`, so nothing runs in your repository if the clone or a `cd` fails. Keep those guards: `set -e` is not enough, because some shells and agent tools run the block where it is ignored.

```sh
(
  repo="$(git rev-parse --show-toplevel)" || exit 1
  clone="$(mktemp -d)/shorts-engine" || exit 1
  git clone --quiet "$repo" "$clone" || exit 1
  cd "$clone" || exit 1
  echo "clone: $clone"   # keep this path for the next block
  git log -1 --oneline || exit 1   # the commit you mean to verify

  npm ci || exit 1
  npm run check || exit 1   # ends silently with exit code 0
  node --test tests/oro.test.mjs || exit 1   # frames against tests/oro
  npm run demo || exit 1   # prints "MP4 aprobado" once per output
  cat build/demo/aprobado.json || exit 1   # names the approved run of both outputs
)
```

`tests/oro.test.mjs` is the comparison with the references: exact pixels on Windows x64, a small tolerance elsewhere. The hashes in `aprobado.json` belong to one run, so do not compare them between runs.

## A case that must fail

A check that never fails proves nothing. This changes the text color in the clone and expects the comparison to fail. Replace `CLONE` with the path printed above; never edit your repository for this.

```sh
(
  cd "CLONE" || exit 1
  test "$(git rev-parse --show-toplevel)" != "$(git -C "$OLDPWD" rev-parse --show-toplevel)" || exit 1   # not your repository
  node -e "const f='src/formatos.mjs',fs=require('fs');fs.writeFileSync(f,fs.readFileSync(f,'utf8').replace('#FFFFFF','#FFE0CB'))" || exit 1
  if git diff --quiet -- src/formatos.mjs; then echo "BROKEN: nothing changed"; exit 1; fi
  if node --test tests/oro.test.mjs > ../sabotage.log 2>&1; then echo "BROKEN: the comparison passed"; exit 1; fi
  grep -E "píxeles|niveles" ../sabotage.log || exit 1   # it must fail because of the pixels
)
```

If it prints `BROKEN` or ends with an error, the verification is broken: report it instead of the change. For a change elsewhere, also break the thing you changed, in the clone, and see its test fail.

## Report and clean up

State the commit, each command with its exit code, and anything skipped and why. Then delete the temporary folder that holds the clone. If the environment blocks deletion, leave the clone in place and report its path.
