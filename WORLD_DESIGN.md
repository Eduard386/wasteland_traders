# Original world — The Serev Basin (working regional name)

## Creative direction

An inhabited arid planet, not Earth after nuclear war. The tone is severe,
dry, mineral, ancient, industrial, and socially distrustful. This is not a
whimsical space western, a cheerful fantasy bazaar, or a theme park of exotic
creatures. No comic aliens, mascot droids, clean ornamental machinery,
saturated candy palettes, or cheerful welcome from strangers. Design original
cultures, species, terminology, material culture and history; do not clone
recognizable worlds, creatures or assets from other games.

**Art and sound direction (binding):** harsh mineral light, bleached stone,
dark oxidized metal, worn copper, dust-filled seams, functional ceramic,
strained workers and sparse field recordings. Give silences room to breathe.
Machines are maintained because people depend on them, not because they are
spectacular. Customs can be restrictive, ambiguous or cruel, not quaint.
A resident may show real loyalty, fear or gratitude after a demonstrated deed;
avoid automatic friendliness and smiling sales pitches. Dialogue can be
emotional without being theatrical or cute.

**Cultural center:** local communities descended from desert nomads and still-traveling
clans. Offworld settlers have their own histories and many share local customs. Their practices of kinship, hospitality, water allocation, testimony,
mourning and apprenticeship predate the present war and cross faction lines.
A droid is an ordinary tool in a family's workshop; a pilot can heed an
elder's knowledge of winds without treating the spacecraft as sacred.
Technology is normal, not a spectacle. Show customs through small decisions,
gestures, speech, worn materials and consequences, not through an obligatory
ancient monument or improbable industrial location in every settlement.

**Mystery in the margins:** one unexplained object or event is enough.
People disagree about the old stone at Wells, but the water station is a
working place with pumps and cisterns. Keep the already simulated Hollow
Tide; do not invent a separate major anomaly in each town. The world is
severe and coherent first, strange second. These are original people and
customs, not a reproduction of another fictional culture.

Preserve the tactile desk, handwriting, radio, finite real supply chains,
contract decisions and the goal of surviving a war whose costs the player
can actually influence. Neither faction is the designated hero or villain.

## P0 — Two-settlement vertical slice (implemented; playtest pending)

* **Benton** (existing ID `rust_town`): sandstone spaceport, copper/iron loading
  rails, awnings, droid repair shops and spare-parts bazaar. Imported fuel
  keeps the machinery running. Focus on industrial life, sound of machinery
  and the coexistence of sophisticated technology and ordinary faith/custom.
* **Wells** (existing ID `iron_wells`): a working water station, copper collectors,
  communal cisterns, shade and an old stone beside the oldest collector. The
  inhabitants need ammunition to defend the installations. Some keepers attribute the water to the stone; others disagree. Focus on water, tradition,
  whispers, and the physical economy of an inexplicable resource.
* These towns already share a road. Keep the atlas topology, stock units,
  prices, ownership, trade, deliveries, and travel model. Both have new
  tabletop materials, generated ambient beds, local handwritten observations
  and contextual spoken lines. Original documentary-style environment
  references for Benton and Wells are in [art/settlements](art/settlements/README.md),
  along with the next two towns. They establish visual continuity for future
  filmed scenes; do not add a city background or permanent photo to the desk.
  The eight prior Tide lines remain; the uncompleted alternate phase takes
  are not shipped. New independent cultural conversations expand the cast.
* **Hollow Tide:** seed-offset ten-day cycle, one warning day, two active
  days, one recovery day, six quiet days. It reduces Benton spare-parts and
  Wells water production by up to two units per active day, bounded at zero.
  Other disasters still apply; normal inventories, prices, NPC freight and
  contracts respond to the physical stock. No artificial price multipliers,
  secret player bonuses or exact remote predictions. A player present locally
  can learn the warning, disruption and recovery through observations and
  speech; the diary remains dated. Recovery does not magically refill stocks.
* Test via `?pilot=1`: a new run starts in either pilot town, using a separate
  save key; all twelve towns and existing rules are still accessible. The two
  town changes and phenomenon are also present in the normal game.
* Fix hometown clinic receipt independently: a completed opening delivery
  earns its thank-you letter immediately. This is gratitude for delivery,
  not a claim that patients have recovered. Later physical aid and the
  campaign report continue to depend on actual consumption.

## P1 — The cultures and twelve material settlement profiles (implemented; audio expansion pending)

### Colonial war: the Directorate and the Clan Accord

The Serev Basin was inhabited by desert clans long before offworld settlers
landed with cargo ships, drills and droids. Some clans welcomed trade and
leased access to water. As settlements grew, the colonial administration
turned concessions into permanent claims over wells, transport and land.
The blue **Directorate** already controls six towns at the opening of the
game, including established colonial settlements and communities brought
under its administration. Its next offensive targets clan-held territory.

The green **Clan Accord** is a wartime agreement among local clans, settled
families and town councils to retain their land, routes and water rights.
Its members have their own disputes over pasture, wells and obligations.
They can reclaim towns or advance into Directorate-held communities. Native
families also live in administered towns; settlers are not all officials or
soldiers. Some oppose expansion but depend on its supply system. Neither
faction is an ethnicity or species; do not turn civilian voices into a
uniform moral chorus. The conflict is asymmetric in origin, not a prohibition
on counterattack or a scripted winner. Towns keep their material culture
when ownership changes.

| | Directorate (blue) | Clan Accord (green) |
|---|---|---|
| Aim | Expand colonial administration and secure wells, fuel and land | Preserve local custody of wells, land and routes; resist annexation |
| Everyday signs | Concession ledgers, inspections, standardized fittings, dispatch stations | Kin obligations, witness agreements, keeper's marks, communal cisterns |
| Argument | Settler families require water and stable supply; common parts keep machines running | Concessions do not erase older claims; councils know which families are in need |
| Cost | Requisition, permits, loss of local control, dependence on command | Friction coordinating supplies, clan disputes and inherited obligations |
| Physical economic model | Standing frontier expense, priority fuel/ammo freight, consistent contracts, stronger escorts | Local emergency expenses, relief/provision freight, variable contracts, greater routing caution |

The Directorate has the first initiative on day four. Later attempts still
alternate; physical readiness decides the outcome. Existing stock, pricing,
road and ownership mechanics remain authoritative. First-hand faction
observations describe the current administration, not hidden remote events.

**Voice and sound direction:** colonial towns have intermittent patrol boots
and short orders even away from the front, stronger during a recent capture.
Non-front patrol ambience never simulates a battle or injury. Clan towns
retain the quieter civilian soundscape. In a captured town one hears both
the new authority and the former residents; no victory announcement without
a real capture. Existing recorded political disagreements remain meaningfully
connected to concessions, control, requisitions, local councils and kinship.

The original recordings refer to the Northern Union and Southern Alliance,
now the armed formations' established radio call signs. This is an explicit
compatibility bridge, not the political names in the atlas, contracts or
awards. New captures use the official names in journal data but their radio
button selects a complete verified sentence (new political name when
available, existing call sign otherwise); never assemble city or faction
words from mismatched takes. Eight new colonial/indigenous lines and 24
complete capture reports were requested as clean speech; transfer failed,
so no new AI recording is claimed as shipped. The approved text for the next
recording pass is in scripts/colonial-dialogue-script.json.

### Next two implemented locations

| Settlement | Character | Existing real economic specialty | Local conflict |
|---|---|---|---|
| Cottonwood | Moisture farms, cultivated fungus terraces, a guest water custom | Food/water exports, imported parts | Broken irrigation threatens both harvests and drinking water; demand for repair goods competes with exports. |
| Hawthorne | Solar fuel stills, workers' yards and shared tank disputes | Fuel exports, imported medicine | A fuel shortage cuts transport; a sick workforce cuts production. |

New local observation, resident roles, environmental reference, and distinctive
ambient bed for each. Existing production, droughts, industry breakdowns,
epidemics, harvests and physical contracts remain the rules. Old conventional
livestock and truck sounds are excluded in the four rethemed settlements.

### Eight further settlements (local descriptions, first-hand notes and roles implemented)

| Settlement | Setting and custom | Keep its current industry |
|---|---|---|
| Mill Creek | Foundry, droid repair benches, apprentices hand tools handle first | Spare parts/ammo; food imports |
| Fairview | Terraced farms, clinic; kin repay a stranger's emergency care | Food/medicine; fuel imports |
| Alkali | Fuel works, cartridge shops, return cords on cargo straps | Fuel/ammo; water imports |
| Cedar Junction | Freight yard, armory, field clinic; two witnesses for freight agreements | Ammo/medicine; food imports |
| Dunham | Fuel depot and landing yard; family cargo marks and local wind guides | Fuel; medicine imports |
| Marlow | Cartridge works, public cistern, an empty seat for the missing | Ammo; water imports |
| Brookfield | Irrigated terraces, communal pumps and the guest's first cup | Food/water; fuel imports |
| Garrison | Droid repair yards, prosthetic clinic, cargo held for missing drivers' kin | Spare parts/medicine; food imports |

All twelve have revised local notes, resident roles, and physical workplaces.
Eight additional tabletop photographs replace the remaining visually generic
surfaces; the Benton/Wells surfaces and Mill Creek/Marlow steel plates remain.
Loaded surfaces crossfade without exposing the fallback table. Twelve distinct
in-game environmental mixes now use the existing recorded/generated beds,
crossfade by location and duck behind speech or pencil writing. No conventional
Earth livestock or truck calls in these locations; civilian incidental sounds
have longer quiet gaps. Fresh AI field recordings and re-recorded dialogue
remain outstanding: generation succeeded but audio file transfer failed.
Do not treat a mix of existing tracks as a new location recording. Retain the
existing contextual voices until complete replacement recordings are available.

### Initial matched-seed production-only measurement (historical)

Run `node scripts/simulate-hollow-tide.mjs 100 40`. Both simulations start
with identical seeded worlds and stop paired observation at a terminal state;
the only toggle is the two-city daily production loss. 3,886 paired city/day
observations per market. See [results](art/hollow-tide-audit.json).

| Target | Mean stock without Tide | Mean stock with Tide | Scarce days without / with |
|---|---:|---:|---:|
| Benton spare parts | 19.57 | 17.34 | 0.08% / 0.18% |
| Wells water | 14.81 | 12.50 | 0.28% / 1.52% |

The event has a genuine effect (particularly Wells), but underlying surpluses
often absorb it. Do not inflate prices artificially. Next design iteration implemented below: temporary heavy cargo loading
suspension, on the affected good only.

### Hollow Tide: heavy loading suspension (implemented, matched experiment)

During the two active days, no new NPC parts shipment can load at Benton,
and no new NPC water shipment can load at Wells. Other goods, hand-loaded
player barter, contracts, road access and previously loaded caravans are
unaffected. Failed launches consume no cargo or provisions. On recovery a
city may dispatch normally if its stocks and orders allow. Directly connected
same-faction towns may receive a dated dispatch warning or suspension notice;
no knowledge of private stock, attack chances or future exact prices.
No extra map UI and no information from across an enemy frontier.

Run `node scripts/simulate-tide-logistics.mjs 100 40`; identical initial worlds,
three modes, 3,882 matched daily observations per market. Only production
loss and bulk loading switches differ; all reported deliveries are actual
cargo arrivals. Initial day-zero dispatch is identical in every mode. See
[the audit](art/tide-logistics-audit.json).

| Affected flow | No Tide | Production only | Production + loading suspension |
|---|---:|---:|---:|
| Benton parts delivered by its convoy | 3,298 | 3,254 | 2,964 |
| Wells water delivered by its convoy | 4,193 | 3,725 | 3,381 |
| Parts shortage at importing towns | 29.93% | 29.91% | 33.51% |
| Water shortage at importing towns | 86.84% | 88.65% | 88.18% |
| New affected shipments during active days | 669 | 643 | 0 |

The loading rule reduces both affected exporters' delivered units by about
9% relative to production only, although substitution by other convoys and
changes in wartime logistics mean water-importer scarcity did not increase
further. Exporter stock can rise because it cannot be loaded. This is a real
incentive to buy before other routes run short, not a guarantee of profit.
Human playtest is still required to establish whether the warning is useful
and whether water is already too scarce. Do not amplify the anomaly until
this is checked.

More phenomena should only be added when they create understandable trading
choices: seasonal routes, inaccessible installations, anomalous storage or
navigation; no arbitrary punishment.

## P2 — Expand presentation after validation

* Record distinct location-specific sound assets and neutral/return
  dialogue to fit the severe direction. Keep original recorded actors where
  possible; redo cheerful old market phrases in restrained, urgent delivery.
  Commission local scenes only when they will serve actual arrival/travel/
  loading video, not as an unused gallery.
* Next anomaly candidate: contradictory navigation signals or anomalous
  travel time near an old installation. Define observable warning signs,
  explicit travel-day/resource effect for both NPC and player, escrow/
  deadline consequences, and matched simulations first; no unexplained
  random penalty or hidden future state in the UI.
* Consider short filmed openings, travel, dialogue, loading and epilogues.
  Use the exact simulated state; do not invent a different outcome in video.
  Keep skippable accessible fallbacks, and avoid dependence on paid APIs.
* Introduce original product names or new goods only when their resource
  chains are specified and trade/contract/freight tests demonstrate balance.
* Test the oblique-camera concept, ambient movement and physical interactions
  separately; do not discard the readable atlas and notebook until a better
  alternative is proven.
