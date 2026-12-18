---
name: verify
description: Confirm that a change in shorts-engine works by running the project from a clean clone, without screen or sound. Use after changing code, references or dependencies, before reporting the change as done.
---

# Verify a change

Needs Node 22+ and FFmpeg 9.1 (see README). Nothing opens a window or plays sound: the demo only writes files. It renders two 12 s videos at low priority.

The clone holds only committed work, so commit first. From the repository root (POSIX shell):

```sh
repo="$PWD"
clone="$(mktemp -d)/shorts-engine"
git clone --quiet "$repo" "$clone"
cd "$clone"
git log -1 --oneline            # the commit you mean to verify

npm ci
npm run check                   # ends silently with exit code 0
node --test tests/oro.test.mjs  # frames against tests/oro
npm run demo                    # prints "MP4 aprobado" once per output
cat build/demo/aprobado.json    # names the approved run of both outputs
```

`tests/oro.test.mjs` is the comparison with the references: exact pixels on Windows x64, a small tolerance elsewhere. The hashes in `aprobado.json` belong to one run, so do not compare them between runs.

## A case that must fail

A check that never fails proves nothing. In the clone only, change the text color and run the comparison again:

```sh
node -e "const f='src/formatos.mjs',fs=require('fs');fs.writeFileSync(f,fs.readFileSync(f,'utf8').replace('#FFF1CB','#FFE0CB'))"
git diff --stat                 # must list src/formatos.mjs
node --test tests/oro.test.mjs  # must FAIL with differing pixels
```

If it passes, the verification is broken: report it instead of the change. For a change elsewhere, also break the thing you changed and see its test fail.

## Report and clean up

State the commit, each command with its exit code, and anything skipped and why. Then `cd "$repo"` and delete the temporary folder.
