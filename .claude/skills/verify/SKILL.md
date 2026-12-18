---
name: verify
description: Confirm that a change in shorts-engine works by running the project from a clean clone, without screen or sound. Use after changing code, references or dependencies, before reporting the change as done.
---

# Verify a change

Needs Node 22+ and FFmpeg 9.1 (see README). Nothing opens a window or plays sound: the demo only writes files. It renders two 12 s videos at low priority.

The clone holds only committed work, so commit first. Run each block whole, from the repository (POSIX shell). Each one is a subshell that stops at the first error, so nothing runs in your repository if the clone fails.

```sh
(
  set -e
  repo="$(git rev-parse --show-toplevel)"
  clone="$(mktemp -d)/shorts-engine"
  git clone --quiet "$repo" "$clone"
  cd "$clone"
  echo "clone: $clone"             # keep this path for the next block
  git log -1 --oneline             # the commit you mean to verify

  npm ci
  npm run check                    # ends silently with exit code 0
  node --test tests/oro.test.mjs   # frames against tests/oro
  npm run demo                     # prints "MP4 aprobado" once per output
  cat build/demo/aprobado.json     # names the approved run of both outputs
)
```

`tests/oro.test.mjs` is the comparison with the references: exact pixels on Windows x64, a small tolerance elsewhere. The hashes in `aprobado.json` belong to one run, so do not compare them between runs.

## A case that must fail

A check that never fails proves nothing. This changes the text color in the clone and expects the comparison to fail. Replace `CLONE` with the path printed above; never edit your repository for this.

```sh
(
  set -e
  cd "CLONE"
  test "$(git rev-parse --show-toplevel)" != "$(git -C "$OLDPWD" rev-parse --show-toplevel)"   # not your repository
  node -e "const f='src/formatos.mjs',fs=require('fs');fs.writeFileSync(f,fs.readFileSync(f,'utf8').replace('#FFF1CB','#FFE0CB'))"
  if git diff --quiet -- src/formatos.mjs; then echo "BROKEN: nothing changed"; exit 1; fi
  if node --test tests/oro.test.mjs > ../sabotage.log 2>&1; then echo "BROKEN: the comparison passed"; exit 1; fi
  grep -E "píxeles|niveles" ../sabotage.log   # it must fail because of the pixels
)
```

If it prints `BROKEN` or ends with an error, the verification is broken: report it instead of the change. For a change elsewhere, also break the thing you changed, in the clone, and see its test fail.

## Report and clean up

State the commit, each command with its exit code, and anything skipped and why. Then delete the temporary folder that holds the clone.
