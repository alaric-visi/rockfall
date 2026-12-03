# Contributing

Thanks for your interest. Bug reports, level designs and pull requests are welcome.

1. Fork the repository and create a branch.
2. `npm install`, then `npm run dev` to play your changes locally.
3. Before opening a pull request, run `npm run lint`, `npm run typecheck`, `npm run levels`
   and `npm test` (and `npm run e2e` if you changed anything in the browser side).
   CI runs the same checks.
4. Keep pull requests focused, and describe what changed and why.

Game rules live in `src/world/` and must stay free of DOM and audio code, so they remain
testable. Please add or update tests in `tests/` when you change the rules. If a rule change
would make existing replays play out differently, bump `RULES_VERSION` in
`src/core/constants.ts`.

New levels go in a world folder under `levels/` (see `levels/README.md`); the in-game level
editor exports them in the right format. Run `npm run solve -- --stars <level-id>` to record a
solution and set the star targets, and commit the file it writes in `levels/solutions/`. By contributing you agree that your work
is released under the project's MIT licence.
