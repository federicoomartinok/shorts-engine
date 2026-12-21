# How changes are made

A change is prepared on a **branch** and proposed as a **pull request**. **CI** runs the tests on Linux and Windows, compares the two results, and runs `npm run check`. After review, it is merged into `main`. Run `npm run check`, `npm test` and `npm run demo` before sending a change, and explain any update to the visual references in `tests/oro/`. See [CONTRIBUTING.md](../CONTRIBUTING.md). If you change the diagram (`assets/diagramas/recorrido.svg`), run `npm run diagrama` and copy the `sha256` it prints into `assets.json`.

A new feature or a fix starts as a case in `tests/corpus/`: a script as a person would write it and an `esperado.json` written from the documentation. Cases that fail today are listed in `tests/corpus/fallas.json`, and a fix takes its case off that list. Nobody adds a name to the list to get CI to pass without giving the reason in the pull request.
