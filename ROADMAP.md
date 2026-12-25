# Wasteland Traders — development roadmap

Short, independently tested iterations deployed to GitHub Pages. Priorities:
causal uncertainty, asymmetric destruction/recovery, coherent rules over UI polish.

| Workstream | Status |
| --- | --- |
| 1. Random generator fixes | Done: full scope keys and reproducible regression tests |
| 2. Game time and state transitions | In progress: one daily update; travel/robbery committed atomically before animations; save migration |
| 3. Economy based on actual supply, demand and stocks | In progress: finite city stocks, specialization, daily production and consumption, marginal barter pricing and NPC freight over the road network; next balance and emergent shortages |
| 4. Random causes with lawful consequences | In progress: drought reduces stocks and production; road washout blocks travel, delays freight in transit and forces detours |
| 5. Asymmetry of creation and destruction | In progress: sudden drought losses, slow replenishment and delayed supply chains; next resilience and positive production events |
| 6. Travel, robbery and guards | In progress: route length consumes rations and advances time, route risk applies, payment cannot consume reserved rations; guards still eliminate ambush risk in this interim version |
| 7. Mass game simulation and balance analysis | Planned: automated seeded agents, property-style checks and survival/economic metrics |
| 8. Remaining defects and technical debt | Ongoing: trade validation and overlapping inventory fixed; link sharing, additional defects and manual playtests remain |

## World topology

Iteration 3: eight settlements, thirteen bidirectional routes. A single road
closure leaves the graph connected. Each trip consumes one unit of food or water
per day of distance; route danger is the total ambush probability for that trip.
Old four-city saves expand in place. The four new settlements temporarily reuse
existing city scenery and have letter markers pending distinct artwork.

Iteration 4: irregular outer loop and interior junctions, full-width map,
road washout temporarily blocks a route, validated barter and non-overlapping
city layout. Next: replace provisional random pricing with actual stock flows
and connect road closures to disrupted deliveries. See [WORLD_EVENTS.md](WORLD_EVENTS.md).


Iteration 5: stocks replace random background pricing. Six goods have finite
warehouses (24 units each), local production and demand, and per-unit marginal
barter quotes. Drought destroys half of existing food/water reserves at onset
and suppresses their production until it ends. Existing saves preserve price
tiers when initialized to stock quantities. NPC supply chains and road effects
on freight are the next iteration, not yet implemented.


Iteration 6: NPC freight now moves physical units between warehouses. One
exporting city can dispatch at most one convoy of up to four units per day,
selecting recipients from demand and outstanding shipments. Roads determine
travel time; washed-out roads freeze freight already on the segment and
cause new routes to detour. Market and map surface incoming and delivered
supplies. Next: revisit travel, robbery, guard reliability and consequences.
