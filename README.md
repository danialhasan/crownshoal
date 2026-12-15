# Crownshoal

[Play in your browser](https://crownshoal.danialhasan.workers.dev/) · [Host a game](https://crownshoal.danialhasan.workers.dev/?host) · [Player wiki](wiki/Home.md) · [Release notes](https://crownshoal.danialhasan.workers.dev/Release-Notes.html)

Crownshoal is a turn-based strategy game set on a chain of islands. Explore the coast, grow towns and hold the lighthouses long enough to win. Play solo against rival houses, share a room with friends or try a custom map in Sandbox.

![A two-stop journey across the shoals, with the first turn shown in aqua](wiki/images/route.png)

## Play your first turn

Choose **Play solo → Build up → Beacon race**. Select your Scout and move toward a lighthouse. To travel farther, choose **Route** and hover over a distant tile. A numbered stop can take several turns to reach. Leave your Engineer on a neutral town to claim it next turn.

New games start with **Adapt**. It picks free projects as you reach each era. Open [Research](wiki/Research.md) to favor **Build** or **Explore** for future projects. Existing matches keep their original rules.

- [Your first game](wiki/Getting-Started.md) covers the three ways to win.
- [Orders and divisions](wiki/Orders.md) explains how to queue stops, review actions and keep a group on one objective.
- [The unit guide](wiki/Units.md) compares all 20 pieces, with cost, movement, health, range and unlocks.
- [Playing with friends](wiki/Multiplayer.md) covers invites, timer votes, host changes and returning to a match.

## Run your own copy

Use Node.js 22.23 or a compatible later version, npm and Python 3.10 or later. The local preview uses Wrangler's local runtime and SQLite. You can play without a Cloudflare account.

```sh
git clone https://github.com/danialhasan/crownshoal.git
cd crownshoal
npm ci
npm run build
npm run preview
```

Open [the local game](http://127.0.0.1:47971/) and press Ctrl+C in the terminal to stop the preview. To try multiplayer alone, create a room and join from a separate browser profile on the same computer. Local rooms and seats stay separate from the public game.

For a single offline HTML file, run the following after the main build.

```sh
(cd app && npm run build:portable)
```

Open `app/standalone/Crownshoal.html`. Keep saves outside `app/` because the next build replaces that directory.

## Change the game

| Start here | What it controls |
| --- | --- |
| [Rules](release/src/rules.ts) and [unit roles](release/src/unitRoles.ts) | Turn resolution, unit costs, abilities and research |
| [Map](release/src/board.ts) and [sprites](release/src/sprites.ts) | Board rendering and pixel art |
| [Group orders](release/src/groupOrders.ts) and [divisions](release/src/divisions.ts) | Group objectives, orders and automated turns |
| [Room logic](release/server/rooms.ts) and [Worker](index.ts) | Seat management, synchronization and multiplayer hosting |
| [Build](build.py) and [distribution](release/distribution/assemble.py) | The playable site, Sandbox, Starwake and release notes |
| [Player wiki](wiki/Home.md) and [wiki builder](tools/wiki.mjs) | How-to articles and reference tables generated from game rules |

Edit the files under `release/` or the top-level Worker sources. Run `npm run build` again before testing the preview.

```sh
npm test
npm run check:wiki
npm run types
npm run check
npm run dry-run
python3 tests/resume.py
```

The checks cover rules, movement, multiplayer rooms, generated documentation, Worker types, local packaging and recovery across restarts. The dry run does not publish anything. The recovery test uses temporary storage and needs port 47973 free.

See [Contributing](CONTRIBUTING.md) for playtests, documentation and bug reports, and [Hosting](HOSTING.md) to run a separate server.

## License

Crownshoal is available under the [MIT License](LICENSE). [Credits and third-party notices](CREDITS.md) describe the artwork, music, fonts and libraries.
