# How changes are made

A change is prepared on a **branch** and proposed as a **pull request**. **CI** runs the tests on Linux and Windows, compares the two results, and runs `npm run check`. After review, it is merged into `main`. Run `npm run check`, `npm test` and `npm run demo` before sending a change, and explain any update to the visual references in `tests/oro/`. See [CONTRIBUTING.md](../CONTRIBUTING.md). If you change the diagram (`assets/diagramas/recorrido.svg`), run `npm run diagrama` and copy the `sha256` it prints into `assets.json`.
