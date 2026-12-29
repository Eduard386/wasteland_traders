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

**Mystery through material consequences:** the old infrastructure works to
a point, but neither side knows everything about it. A family may live off a
monolith's water, a mechanic may refuse to cut stamped metal, and an old
observatory may be a fuel plant. Explain what happens and what people believe,
not the final origin of every phenomenon. Strange details should affect
work, survival, law, trade, health, logistics or local memory. Avoid a generic
fantasy encyclopedia and arbitrary magical punishment.

Preserve the tactile desk, handwriting, radio, finite real supply chains,
contract decisions and the goal of surviving a war whose costs the player
can actually influence. Neither faction is the designated hero or villain.

## P0 — Two-settlement vertical slice (implemented; playtest pending)

* **Benton** (existing ID `rust_town`): sandstone spaceport, copper/iron loading
  rails, awnings, droid repair shops and spare-parts bazaar. Imported fuel
  keeps the machinery running. Focus on industrial life, sound of machinery
  and the coexistence of sophisticated technology and ordinary faith/custom.
* **Wells** (existing ID `iron_wells`): an ancient water-bearing monolith,
  copper collectors, communal baths and giant mushroom shade. The
  inhabitants need ammunition to defend the installations. Nobody knows
  whether the stone is geological or a machine. Focus on water, tradition,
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

### Trading and politics: two ideas about one infrastructure

The basin survives on old water collectors, rail fittings, condensers and
transport machinery. A dispute over who can allocate these common resources
became a fight over jurisdiction. Neither side owns the truth or represents
a single ethnicity, religion, or species. Towns retain their own material
culture even after capture; the authority and dispatch system change.

| | Northern Union | Southern Alliance |
|---|---|---|
| Ideal | Common standards and shared infrastructure | Local custody of inherited sites and town councils |
| Material culture | Matched fittings, stamped ledgers, dispatch stations, guild apprenticeship | Distinct workshop patterns, keeper's marks, communal cisterns, local councils |
| Strong case | A repaired pump or a common spare part should work across the basin | A distant clerk cannot know which local families need water first |
| Cost | Requisitions, central paperwork and unequal distribution | Friction coordinating supplies, incompatible parts and disagreements between councils |
| Physical economic model | Standing frontier expense, priority fuel/ammo freight, more consistent contracts, stronger escorts | Local emergency expenses, relief/provisions freight, variable contracts, greater routing caution |

These are the existing tested ownership-dependent policies, not new story-only
stat modifiers. The current faction names stay until all names, voices,
awards, radio and interface can be changed together. First-hand observations
in Notes are limited to one new setting observation per city/day; repeated
reception does not create a flood. New voiced disagreements introduce a
Union clerk, Union carrier and Alliance grower (nine separately indexed
complete utterances on three actor reels); existing faction conversations
remain. The Wells keeper custom and Benton rails memory are local and
not omniscient reports. Audio levels, timing and decoding were checked;
listening review remains pending.

### Next two implemented locations

| Settlement | Character | Existing real economic specialty | Local conflict |
|---|---|---|---|
| Cottonwood | Cultivated giant-fungus canopy terraces, moisture farms, mist carts, crop market | Food/water exports, imported parts | Broken irrigation threatens both harvests and drinking water; demand for repair goods competes with exports. |
| Hawthorne | Solar fuel distilleries, copper stills, ceramic heat towers, workers' yards | Fuel exports, imported medicine | A fuel shortage cuts transport; a sick workforce cuts production. |

New local observation, resident roles, environmental reference, and distinctive
ambient bed for each. Existing production, droughts, industry breakdowns,
epidemics, harvests and physical contracts remain the rules. Old conventional
livestock and truck sounds are excluded in the four rethemed settlements.

### Eight further settlements (local descriptions, first-hand notes and roles implemented)

| Settlement | Setting and custom | Keep its current industry |
|---|---|---|
| Mill Creek | Subterranean casting galleries, brass measuring rings, shift canteen and guild apprenticeship | Spare parts/ammo; food imports |
| Fairview | Cliff-grown medicinal crops, warm mineral grotto clinic, dried pharmacy ingredients | Food/medicine; fuel imports |
| Alkali | Salt mirror fields, steam collectors, cartridge foundries in shade | Fuel/ammo; water imports |
| Cedar Junction | Cliffside freight junction, field surgeons, stone waystones recording safe passage | Ammo/medicine; food imports |
| Dunham | Wind-powered distillery at a ruined observatory, fuel seals stamped with old star charts | Fuel; medicine imports |
| Marlow | Ceramic firing chambers, old cisterns with unknown depth and delayed echoes | Ammo; water imports |
| Brookfield | Terraced farms supplied by an ancient subterranean river, shared water-wheel distribution | Food/water; fuel imports |
| Garrison | Repair yards under a fortress carved into an extinct volcanic vent, prosthetic device clinic | Spare parts/medicine; food imports |

All twelve are now distinct in the running notebook and resident roles.
The first-hand observations are permanent local knowledge, not fabricated
current events. Only one new setting observation per town/day; a dispatch
warning can take priority over permanent scenery. Even after capture, the
built environment and practices stay local. New custom sound beds for casting
galleries, mineral grottos, salt mirrors and the buried river were submitted
and completed by the audio generator, but the file transfer was unavailable.
They are **not shipped**. Existing generated/bundled industrial, wind and
oasis beds are shared with the new locations for now. Existing voices are
not re-recorded yet; routine friendly return comments now require goodwill,
verified civic aid or actual occupation/recapture. No Earth livestock or
conventional jeep/truck sounds in the twelve reinterpreted towns. Ambient
silence is also a cue; the affected heavy installations are quieter during
the active Tide.

The atlas uses SEREV BASIN / FREIGHT ROUTE SURVEY printing, dry exposed
strata instead of green woodland fills, seasonal tributaries and numbered
infrastructure relays instead of invented extra settlements. Printed town
footprints, graph routes and hit geometry are unchanged. The two plates are
rebaked with the original art substrate and the updated survey manifest.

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

* Upgrade the remaining eight towns' sound assets and neutral/return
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
