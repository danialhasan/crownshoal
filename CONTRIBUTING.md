# Contributing to Crownshoal

For a bug report, [open an issue](https://github.com/danialhasan/crownshoal/issues/new) with the game version, device, game mode, what you clicked, what happened and what you expected. A short reproduction on a new map helps. Leave out seat links, room codes, player names, saves, chat and private screenshots.

## Test a change

Follow the [setup steps](README.md#run-your-own-copy). Edit the source in this checkout. The build recreates `app/` on every run.

- For a rule change, put a small reproducible case in `tests/` and run `npm test`.
- For a multiplayer change, include the effect on existing rooms and run `python3 tests/resume.py`. The test starts and stops its own local server.
- For a UI change, use a desktop browser and a narrow touch screen. With the preview open, the following commands exercise local game flows in fresh, muted browser profiles. They require Chrome and the Playwright WebKit browser.

```sh
app/node_modules/.bin/playwright install webkit
node tests/pages.mjs http://127.0.0.1:47971/
node --experimental-strip-types tests/route-browser.mjs http://127.0.0.1:47971/
node --experimental-strip-types tests/route-confirmation.mjs http://127.0.0.1:47971/
node tests/eras-browser.mjs http://127.0.0.1:47971/
```

Check your diff for generated output, local files and any player data. In the pull request, explain the change from the player’s point of view and list the checks you ran.

## Improve the wiki

The [player wiki](wiki/Home.md) lives in this repository. Correct an article by editing its Markdown file. To change the format or commentary in the Units and Research pages, edit `tools/wiki.mjs`. To fix an incorrect rule, check the game source first.

```sh
npm run wiki
npm run check:wiki
```

Commit the updated pages with the change. The check compares both reference pages with the game data, follows local links and flags missing or unreachable articles.
