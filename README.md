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

### Fixed-camera city scenes

The ordinary campaign uses twelve unique city views, each seen through a stationary camera at the seated trader's eye level. A common rug layer preserves the physical foreground and cargo coordinates in every city. [Open the separate demo](https://eduard386.github.io/wasteland_traders/?scene=demo) to see the repeatable Vardesh sample with its own save namespace; the normal save remains untouched. The legacy manual barter experiment is still available via `?manual=1`.

Cargo consists of reusable alpha sprites placed on the rug; stock changes fade in and out. Normal quantities use one sprite per unit and large piles show up to eight with the exact count. A gray translucent single item represents missing stock: selecting any cargo type opens Trade and directs spoken offers toward that item without changing inventory. The notebook holds no duplicate cargo row.

The realistic leather notebook and left hand are one photographed prop, with the live map printed into the left page and Notes/Trade/Rewards on the right. The thumb overlays the ink; the entire spread and hand share the same tilt. The city, rug and cargo gently sway together, while the held book moves on a separate subtle breathing cycle; reduced-motion users have a stationary view. Rewards are photographed keepsakes collected on their own page. On reopening Notes all recorded entries appear immediately, while first reception on a new day still follows the news clock. Narrow screens retain the city/rug treatment and allow the spread to be panned. Merchants speak off camera; no buyer or handshake video overlays the scene. The static city plates can later be replaced by locked-camera loops that preserve foreground coordinates.
