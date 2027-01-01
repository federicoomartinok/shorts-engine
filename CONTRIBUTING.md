# Contributing

Use synthetic examples and document where each resource comes from. `npm ci` installs the local hooks. Before sending a change, run `npm run check` and the test file that covers it, such as `node --test tests/oro.test.mjs`; CI runs the whole suite. Explain any update to the visual references. A pull request that touches `tests/` needs a "Test changes" section in its description, or CI fails.

See also [How changes are made](docs/how-changes-are-made.md), [what publishing verifies](VERIFICATION.md), the [changelog](CHANGELOG.md) and the [security policy](SECURITY.md).
