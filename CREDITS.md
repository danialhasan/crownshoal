# Credits and notices

Crownshoal’s game code, documentation, pixel art routines, music, crown emblems, icons and harbor illustrations are distributed with the project under its [license](LICENSE). The wiki images show the game running in isolated local tests.

The game draws pieces and terrain with Canvas. [Sprites](release/src/sprites.ts), [models](release/src/models.ts) and [terrain](release/src/terrainArt.ts) control the art. The [map score](release/src/music.ts) and [Starwake score](release/distribution/starwake/music.js) are synthesized in the browser.

## Third-party components

| Component | Credit and terms |
| --- | --- |
| Jersey 10 | The Soft Type Project Authors, [SIL Open Font License 1.1](release/public/licenses/jersey-10.txt) |
| Nunito Sans | The Nunito Sans Project Authors, [SIL Open Font License 1.1](release/public/licenses/nunito-sans.txt) |
| Effect | Effectful Technologies, [MIT](release/public/licenses/effect.txt) |
| ws | Einar Otto Stangvik, Arnout Kazemier, Luigi Pinca and contributors, [MIT](release/public/licenses/ws.txt) |

The [Worker lockfile](package-lock.json) and [game lockfile](release/package-lock.json) list the other packages used during development and builds. Each dependency retains its own license.
