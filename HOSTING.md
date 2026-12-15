# Hosting Crownshoal

For a local game, use the [quick start](README.md#run-your-own-copy). Every preview has its own local room store. Keep the process running while testing.

## Run a separate public instance

1. Build the site from the repository root. Run the checks in the [README](README.md#change-the-game) and inspect the dry-run output.
2. Choose a unique Worker name in `wrangler.jsonc` for your own instance. Check the account, plan and limits before deploying. Keep the room and feedback bindings and the ordered migrations together.
3. Check the signed-in account with `npx wrangler whoami`. When you intend to publish, use `npx wrangler deploy` from the root.
4. Check the deployment’s home page, release notes and a new test room in two separate browser profiles. An invite belongs to the server that issued it.

The Worker serves `app/dist/`. Each online room has its own SQLite-backed Durable Object. The game stores seats and turns on that server, so handing off the host lets a group continue after the original host goes offline. Rooms expire after seven days without activity. Schedule upgrades between games when possible.

## Player data

Hosted feedback goes to the instance’s feedback store. It expires after 30 days. The form includes the player’s message, category, game screen, version and a random receipt. Treat the message as private. The in-game form is separate from public GitHub issues.

The hosted client can send anonymous counts of short button sequences to the same instance. Players can turn sharing off on the home screen, during setup, in the lobby or in the game menu. The client also honors Do Not Track and Global Privacy Control. The counts exclude names, typed text, coordinates and room identifiers. Daily aggregates expire after 14 days. The offline build sends no counts.

This repository ships with report access disabled. A separate operator must configure their own public verifier to enable signed reports. Keep all signing material outside the checkout. Never publish Wrangler state, room databases, environment files, feedback exports or seat links.
