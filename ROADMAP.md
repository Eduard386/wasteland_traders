# Wasteland Traders — development roadmap

Short, independently tested iterations deployed to GitHub Pages. Priorities:
causal uncertainty, asymmetric destruction/recovery, coherent rules over UI polish.

| Workstream | Status |
| --- | --- |
| 1. Random generator fixes | Done: full scope keys and reproducible regression tests |
| 2. Game time and state transitions | In progress: one daily update; travel/robbery committed atomically before animations; save migration |
| 3. Economy based on actual supply, demand and stocks | Planned: production, consumption, deliveries, market stock and derived pricing |
| 4. Random causes with lawful consequences | In progress: drought prototype; next road washout and supply disruptions |
| 5. Asymmetry of creation and destruction | Planned: damage cascades, slow replenishment and resilience; positive events create opportunity rather than free wealth |
| 6. Travel, robbery and guards | In progress: route length consumes rations and advances time, route risk applies, payment cannot consume reserved rations; guards still eliminate ambush risk in this interim version |
| 7. Mass game simulation and balance analysis | Planned: automated seeded agents, property-style checks and survival/economic metrics |
| 8. Remaining defects and technical debt | Ongoing: validate transactions, fix save/link/UI bugs, automated checks and manual playtests |

## World topology

Iteration 3: eight settlements, thirteen bidirectional routes. A single road
closure leaves the graph connected. Each trip consumes one unit of food or water
per day of distance; route danger is the total ambush probability for that trip.
Old four-city saves expand in place. The four new settlements temporarily reuse
existing city scenery and have letter markers pending distinct artwork.

Next: washout as an event that temporarily closes a particular road; rerouting
and disrupted supply. Continue replacing the provisional random market pricing
with actual stock flows. See [WORLD_EVENTS.md](WORLD_EVENTS.md).
