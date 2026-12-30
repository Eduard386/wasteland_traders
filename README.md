# Wasteland Traders

A single-player barter and survival game set in the Serev Basin, on an arid inhabited planet where ancient infrastructure, industrial technology, and a war over dwindling supplies shape life. Played on a physical trading table with a different material in each settlement.
The atlas, notebook and market are always present. Curving roads and distinct settlement footprints are printed into the
weathered atlas; adjacent town names change ink color with territorial ownership and
hostility, without city pins. Trade physical goods, read
local handwritten news, listen to delayed road broadcasts, annotate roads with handwritten pencil arrows, and choose when to travel or hire escorts.
Twelve settlements belong to two rival factions. Their economies and frontier
change through physical stock, freight and war. Tick the handwritten checkbox to accept delivery contracts for
real goods, earn or lose trust independently with each side, and survive until
one faction controls the entire atlas. Finish as its trusted ally or survive as
an independent trader; bankruptcy, exile or an enemy victory ends the run in defeat.
The opening briefing explains these goals and the basic controls before play.
Hostile settlements refuse entry; patrols operate only within a faction.
There are no visible prices, risk percentages, live NPC positions or remote
inventory counts.

**[Play](https://eduard386.github.io/wasteland_traders/)**

## Run locally

Node.js 24 and npm:

```sh
npm ci
npm run dev
npm run check
npm test
npm run build
```

All simulation runs locally in the browser. A new game starts in a seeded random
settlement on Day 1. The current version saves the active run in local storage,
including a journey already resolved before its animation. Old versions'
saves are deliberately unsupported; a schema/rules release can change
`SAVE_KEY` to start fresh. Sound is on by default, subject to browser audio
activation. Notebook reception starts ten real seconds after Begin journey or later arrivals, with
delivery requests, radio recordings and handwritten news mixed in a saved random order at paced intervals. Requests are written in place, with a checked Accept delivery box that changes to Deliver at the destination; accepted contracts cannot be abandoned, and deadlines still apply; open contracts are copied fully written to the top of the next day’s notebook, without delaying incoming news. Successful delivery checks Deliver and writes Payment received. on the next line with pencil sound and the recipient voice. Accepted orders are recovered from the active contracts if a saved notebook snapshot is missing; orders resolved while travelling remain visible on arrival. Contract actions have distinct spoken confirmations, and travel plays engine ignition and shutdown. The atlas and market fit the screen without internal scrolling; the notebook remains scrollable.
Ordinary reported news is spoken in one of two AI-recorded trader voices before the short handwritten note appears two seconds later. Caravan sightings describe only final delivery legs; manually mark their cargo on the atlas via Caravan → goods. Contracts have variable payouts, and completing one alienates the opposing faction even outside the frontline. Three new requests at most are posted per reception, including a multi-leg destination when available within four travel days. The spiral notebook, card slides, graphite target marks and surface crossfades keep the tabletop continuous. Arrivals also change the shared morning/day/evening/night illumination; at night a warm lamp lights the atlas. This is atmosphere only: journeys, markets, contracts and provisions still advance in whole game days.
Radio uses standalone, playable English voice recordings with static, including spoken dates for older reports. No text duplicates the tracks; playback is independent of the ambient sound toggle.

## Design and development

- [Economy and barter](ECONOMY.md)
- [World events and information](WORLD_EVENTS.md)
- [Balance experiments](BALANCE.md)
- [Architecture and checks](DEVELOPMENT.md)
- [Remaining roadmap](ROADMAP.md)

GitHub Actions checks types, lint, rules and build before deploying main to Pages.

### Fixed-camera Vardesh visual trial

[Open the separate demo](https://eduard386.github.io/wasteland_traders/?scene=demo) on a wide desktop screen. This starts a repeatable Vardesh sample campaign with a separate save namespace and example cargo. The main save remains untouched. Add `?scene=1` to the ordinary game URL to use the same visual treatment only when visiting Vardesh. Other settlements and narrow screens retain the established tabletop.

The static courtyard plate includes the rug at the exact locked camera perspective. Cargo consists of reusable alpha sprites independently placed on that plate; inventory changes gently fade in/out without generating a new image or changing economic state. Normal quantities use one sprite per unit. Large piles show up to eight units and the exact count. The open book uses a separate bound-page print of the exact atlas ink and Notes/Trade tabs; the map, book and proportionately scaled left hand all share the same slight counterclockwise tilt. The merchant's spoken proposal and confirmation identify the off-camera buyer. No buyer or handshake video overlays the scene. A future silent locked-camera loop may replace the original plate, preserving all coordinates.
