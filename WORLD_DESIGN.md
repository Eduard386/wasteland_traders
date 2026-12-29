# Original world — The Serev Basin (working regional name)

## Creative direction

An inhabited arid planet, not a version of Earth after a nuclear war.
Ancient, sometimes inexplicable physical phenomena coexist with industrial
technology. A mechanic can repair a droid under a prayer tag; copper
condensers can feed water into a traditional bathhouse; a bazaar can sell
spacecraft parts beside ancient stone. People live ordinary lives inside
an extraordinary world. Use original cultures, species, terminology, visual
identity and history; never borrow specific franchise characters or assets.

The governing rule: **a strange detail must eventually matter to a trader
or reveal how someone lives**, not just decorate a familiar post-collapse
setting. Keep the tactile desk, handwritten notes, radio, real supply chains,
contract choices and current goal of survival through the war.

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

## P1 — The cultures and the next settlement pair (in progress)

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

### Remaining eight town designs (planned, not yet in game)

| Settlement | Setting and custom | Keep its current industry |
|---|---|---|
| Mill Creek | Subterranean casting galleries, brass measuring rings, shift canteen and guild apprenticeship | Spare parts/ammo; food imports |
| Fairview | Cliff-grown medicinal crops, warm mineral grotto clinic, dried pharmacy ingredients | Food/medicine; fuel imports |
| Alkali | Salt mirror fields, steam collectors, cartridge foundries in shade | Fuel/ammo; water imports |
| Cedar Junction | Cliffside freight junction, field surgeons, stone waystones recording safe passage | Ammo/medicine; food imports |
| Dunham | Wind-powered distillery at a ruined observatory, fuel seals stamped with old star charts | Fuel; medicine imports |
| Marlow | Ceramic foundries, apprentice craft competitions, echo chambers in old cisterns | Ammo; water imports |
| Brookfield | Terraced farms supplied by an ancient subterranean river, shared water-wheel distribution | Food/water; fuel imports |
| Garrison | Repair yards under a fortress carved into an extinct volcanic vent, prosthetic device clinic | Spare parts/medicine; food imports |

Each future batch will add an identifiable structure, resource chain, cultural
habit, voices, local sound and a decision that matters to trading. Avoid
simply re-skinning the same backdrop.

### Matched-seed physical economy measurement (completed)

Run `node scripts/simulate-hollow-tide.mjs 100 40`. Both simulations start
with identical seeded worlds and stop paired observation at a terminal state;
the only toggle is the two-city daily production loss. 3,886 paired city/day
observations per market. See [results](art/hollow-tide-audit.json).

| Target | Mean stock without Tide | Mean stock with Tide | Scarce days without / with |
|---|---:|---:|---:|
| Benton spare parts | 19.57 | 17.34 | 0.08% / 0.18% |
| Wells water | 14.81 | 12.50 | 0.28% / 1.52% |

The event has a genuine effect (particularly Wells), but underlying surpluses
often absorb it. Do not inflate prices artificially. Next: human playtest
and a stronger logistics-oriented consequence if the player can understand
and exploit the warning. Evaluate temporary bulk freight loading delays,
including impact on actual deliveries, without blocking player access or
altering an already moving convoy. No new freight restriction in this batch.

More phenomena should only be added when they create understandable trading
choices: seasonal routes, inaccessible installations, anomalous storage or
navigation; no arbitrary punishment.

## P2 — Expand presentation after validation

* Commission coherent local scenes, unique voices, soundscapes and
  settlement silhouettes, then update atlas printing and civic objects.
* Consider short filmed openings, travel, dialogue, loading and epilogues.
  Use the exact simulated state; do not invent a different outcome in video.
  Keep skippable accessible fallbacks, and avoid dependence on paid APIs.
* Introduce original product names or new goods only when their resource
  chains are specified and trade/contract/freight tests demonstrate balance.
* Test the oblique-camera concept, ambient movement and physical interactions
  separately; do not discard the readable atlas and notebook until a better
  alternative is proven.
