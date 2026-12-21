---
name: test-design
description: Choose tests and assertions for a bug fix or new behavior in shorts-engine, or check whether existing tests catch a regression.
---

# Choose a test

Use the highest-level interface that exposes the failure.

- For script errors, exercise `chequear` or the `check` command.
- For positions and colors, inspect the drawn frame. Calculate expected
  values independently of the engine.
- For the whole picture, compare against [the references](../../../tests/oro/).
- Reserve MP4 tests for changes introduced by encoding. They are the slowest.
  Verification compares the MP4 with what the engine drew, so a faithful
  encoding of a wrong drawing still passes.

## Check coverage

Read the existing assertions. Deliberately break the rule, in a clone, and see which tests
fail for the intended reason. Undo just that change and rerun.
Add a case only if it catches a distinct failure. Watch it fail without
the fix and pass with it.

For each threshold, run one passing control and one failing control.
Report the limit and both measurements in the PR.
Generate test images and sounds in code with identical results on Linux
and Windows. Count a skipped test or a missing result as a failure.

Copyright 2026 OpenAI. [Apache-2.0](../../../LICENSE).
Modified for shorts-engine from [openai/jillclimb at 0ebfe1c](https://github.com/openai/jillclimb/blob/0ebfe1cd020ea3e119eb54b6032e7ad606cece77/.agents/skills/test-design/SKILL.md).
