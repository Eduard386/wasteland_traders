# Wasteland Traders — development roadmap

Short, independently tested iterations deployed to GitHub Pages. Priorities:
causal uncertainty, asymmetric destruction/recovery, coherent rules over UI polish.

| Workstream | Status |
| --- | --- |
| 1. Random generator fixes | Done: full scope keys and reproducible regression tests |
| 2. Game time and state transitions | Done: daily update, paid failed journeys, atomic travel/robbery and save migration |
| 3. Economy based on actual supply, demand and stocks | Implemented: stocks, prices, stale freight contracts, physical logistics expenses and provisions; balance remains iterative |
| 4. Random causes with lawful consequences | In progress: drought reduces stocks and production; road washout blocks travel and delays freight; raiders raise the shared road hazard; workshop failures suppress production, cause repair demand and disrupt exports |
| 5. Asymmetry of creation and destruction | In progress: sudden drought losses, slow replenishment and delayed supply chains; resource-dependent repairs; next resilience and positive production events |
| 6. Travel, robbery and guards | Implemented: failed journeys also spend time, provisions and agreed guard fees; no free closure discovery; guards reduce but never eliminate danger |
| 7. Mass game simulation and balance analysis | Implemented: 3,000 seeded player parties, cautious/aggressive/random, and economic audit; repeat after changes |
| 8. Remaining defects and technical debt | Ongoing: trade validation and overlapping inventory fixed; link sharing, additional defects and manual playtests remain |
| 9. Settlement identity | Core done: unique artwork, names, specialties; state-specific scene variants pending |
| 10. Radio, rumours and uncertainty | In progress: dated automatic local bulletins and archive, player knowledge separate from simulation (short real-time radio delay planned); local radio range, incomplete caravan sightings, dated closures/reopenings and ranger patrols implemented; next richer information sources |
| 11. Travel journal | Done: persistent notebook, local dated news, player notes and manual map tokens |
| 12. Dynamic environment | Planned: city conditions driven by events and stock levels; distinct visuals for prosperity, shortages and disasters |
| 13. Sound atmosphere | Base done: opt-in ambience and tactile effects; richer location sounds and optional spoken radio pending |
| 14. Causal event catalogue and cascades | Implemented: drought, washout, epidemic, breakdown, fire, harvest, raiders and patrols; recent traffic and cargo value drive raid pressure, low scrap weights breakdown exposure |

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

Iteration 7: caravan manifests display the next leg, goods and quantities on
the map from day zero; a selectable ledger shows origins, destinations,
remaining leg time, delays and recent loss reports. Raids affect NPC freight
and the player on the same road; cargo losses remove real inventory, not
arbitrary price modifiers. Guard fees and damage reduction are provisional.
50 × 60 economy simulation: 28,552 units delivered, 8,924 lost, 1,285
caravan-days delayed, 405/144,000 empty stock slots (0.28%), vs 16.06%
without freight. This is not a full player-strategy balance benchmark.

Next atmosphere work: distinguish settlements through their production,
original scenery and ambient sound; surface actual supply failures as dated
traveller reports, route conditions and resident reactions. Later, introduce
report age and incomplete information rather than omniscient announcements.

## Iteration 8 — information is a resource

Radio intercepts in settlements collect actual reports generated by the
simulation. Day zero broadcasts are immediately available; later reports
arrive one day after the observation. The button pulses when unread reports
exist. No rations or time are spent by listening. There is a persistent archive
and a travel journal in both settlements and on the map. Prior saves gain
reports about observable existing events but do not invent old player actions.

The real hazard is unchanged by reading. The map shows baseline risk until
a reported raid, then an estimated risk and observation day. An intercepted
all-clear restores the baseline estimate; the player never learns exact
expiry merely from the interface. Guards reduce actual risk and show an
estimate based on received reports; fees stay based on baseline danger
so that listening cannot increase cost or reveal an undisclosed event.
Physical washout closures and current market/freight data are still public;
remote information constraints remain a later iteration.

## Atmosphere and simulation backlog (ordered)

1. **More causes and cascades:** workshop breakdown with resource-dependent
   repair and epidemic (medicine demand, lost labour, physical caravan
   transmission) are implemented. Next warehouse fire (physical inventory
   destruction) and positive harvest/workshop output (additional capacity).
   Use actual traffic and scarcity as causal inputs to future raid pressure.
   Each event defines cause, affected entity, onset, ongoing effects, end,
   recovery, player observation, reports and a reproducible regression test.
2. **Settlement identity:** eight original city scenes and distinct map
   icons; identify industry, living conditions and a consistent local voice.
   No generic reused artwork in the finished version.
3. **Dynamic world presentation:** visible evidence of shortages, dry wells,
   missing shipments, damaged roads and recovery. Scene variants and
   ambient effects follow real world state rather than independent rolls.
4. **Information geography:** local radio range, unknown caravan cargo counts,
   dated route observations and gate inspection implemented in iteration 11.
   Next: market-price memories, rumor credibility, richer information sources.
5. **Sound:** original ambient loops by location, sparse road/market
   effects, distinct event sounds, radio static and later spoken dispatches.
   Require user gesture to enable audio, mute and separate volume options.
6. **Player balance:** seeded mass simulations comparing cautious,
   aggressive and uninformed strategies; assess survival, inventory,
   guard fees, road choices and recovery after a cascade. Maintain CI.

## Iteration 9 — industrial breakdown and physical repair demand

A seeded 15% chance on an eligible day starts one failure in a city with
industrial specialization (fuel, ammo, medicine or scrap). The affected
production stops entirely and new exports of that good are suspended. The
city still consumes existing reserves and takes imports. Repair consumes
4–7 actual scrap units, retaining a two-day local scrap reserve. Unmet
replacement-part demand enters the freight target and marginal barter price;
existing outbound cargo and previously dispatched shipments continue normally.
When all parts are acquired, two to four days of labour are required. No
preassigned end date or magically restored stocks; deliveries are installed
on a subsequent day. Player barter can supply the same warehouse.

Local city notices show stopped output and remaining parts, and remote map
markers rely on dated radio reports; completion generates a new broadcast.
50 × 60 economy simulation: 303 failures, 290 completed repairs, 118
waiting-for-parts days with freight versus 296 failures, 281 completed
repairs, 189 waiting days without freight. Later spawn opportunities depend
on prior repair completion, so aggregate counts are not matched pairs.
Controlled tests also verify a blocked shipment delays rebuilding and
lost downstream supply changes prices without a price roll.

## Iteration 10 — epidemics, clinic demand and transmission

A seeded initial outbreak can appear on an eligible day (8% chance).
Cities with low water or food reserves are three times as likely to be
selected. Severity is an abstract 1–6 game index. Actual daily treatment
consumes two medicine units to reduce severity by one; zero treatment
increases severity by two, partial treatment holds it steady unless
water or food reserves are low. Specialty output falls, and ordinary reserve
recovery stops. Treatment can end the outbreak without a predetermined date.

NPC freight requests extra medicine, while convoy legs leaving a sick
city record exposure. On actual arrival (including at a junction), a
seeded 10% + 3% per severity point transmission roll can introduce a new
outbreak. Blocked or destroyed shipments cannot trigger an arrival.
Clinic demand, severity and exposure survive reload. Local notices, scene
tint, market quotes, dated broadcasts and intercepted map markers describe
the consequences. Distinct artwork, player illness and audio are deferred.

50 × 60 no-player economy simulation: 371 local outbreaks in connected
worlds (206 due to caravans), 358 recovered, 86 severe city-days; isolated
worlds had 120 outbreaks, 88 recovered and 1,079 severe city-days.
Freight both transmits the outbreak and delivers medicine; no-route worlds
are a deliberately extreme comparison, not paired equivalent outbreaks.

## Iteration 11 — local radio, uncertain traffic and ranger protection

Every radio intercept is geographically scoped: city events in the current
or a directly adjacent settlement, and road events only on incident edges.
Both directions are heard. The archive preserves older intercepted reports.
No fresh information comes from a distant road just because it connects
to a neighboring city.

For each physical NPC leg departure a fixed seeded 55% chance produces a
same-day sighting, reporting only direction, goods type and observation day.
The player must intercept it while in range and before the nominal leg
travel duration has elapsed. Markers are stationary dated observations, not
live cargo icons. No current quantities, route progress, delay, or cargo
loss amount is exposed: the world continues independently. Local warehouse
delivery goods may be observed after arrival, without convoy cargo counts.
The map shows static remote specialties rather than live remote prices.
Historical sightings remain in the archive; only fresh sightings on
adjacent roads appear on the map.

Road washout/reopening markers rely on intercepted observations. A failed
departure or escort enquiry checks the selected adjacent road at the gate,
records a local observation and spends no rations or time. A known closure
can be rechecked even without rations. No exact remaining closure duration
is revealed.

On raid expiry, a seeded 55% chance of ranger victory starts a 2–4 day
patrol on that road. Actual risk is 55% of ordinary danger while patrolled;
both freight and the player benefit, and guards still further reduce risk.
Onset and withdrawal broadcasts update the player's estimate only when
received. Patrols temporarily deter new raids on the same road. No live
patrol status or predetermined end date is displayed.

Radio simulation (50 worlds × 60 days): 20,227 of 36,661 leg departures
broadcast sightings (55.2%); at Rust Town 2,569 of 4,717 incident departures
were locally available (54.5%). The simulation also generated 130 ranger
patrols and 379 patrol road-days. Actual observations still require the
player to intercept while within range. All 55 rule tests pass.

## Iteration 12 — warehouse fires and irreversible inventory loss

A seeded ignition affects a real shared warehouse (food and medicine,
or fuel and ammunition), destroying 50–75% of its reserves immediately
(rounded up). A fire consumes 4–6 actual water units over subsequent
days; an uncovered requirement leaves the warehouse burning and removes
25% of the remaining affected stock each day. There is no predetermined
end date, automatic restoration, or second random damage roll. Fire demand
changes water quotes and NPC freight orders. The affected city suspends
new exports of burning goods. The local market shows actual losses and
outstanding water demand, with a smoke-toned background; distant players
learn only by intercepting local onset/containment broadcasts.

A fire can interact with drought, washouts, sickness and workshop failures:
less water means longer fires, destroyed medicine can worsen illness,
and interruptions to freight can compound shortages. Player barter and NPC
deliveries contribute to containment through the same stock system.

Simulation (50 seeds × 60 days in each mode, without a player): connected
worlds had 228 fires, 223 contained, 261 burning city-days, 3,049 units
destroyed and 1,221 water used. Isolated worlds had 169 fires, 141 contained,
999 burning city-days, 3,902 units destroyed and 784 water used. The
different incident counts reflect the one-active-fire limit, not a change
in ignition probability. All 62 rule tests pass. Parameters are provisional;
dedicated fire artwork and sound are deferred. Next: a favorable cause
that creates productive capacity and trade opportunities instead of free wealth.

## Iteration 13 — favorable weather and constrained harvest

At a food-producing settlement a seeded 12% eligible-day roll can open
a 3–5 day growing window. Ordinary production continues. After daily
production and emergency consumption, up to two extra food units can be
stored by spending one real water unit above a four-day ordinary reserve
and all outstanding firefighting demand. Drought, a burning food warehouse,
or severe illness prevent extra yield; mild illness limits it to one unit.
Full warehouses cannot absorb new food and do not spend additional water.
No automatic price change, inventory gift, or guaranteed profit. The
additional supply can attract NPC freight using ordinary trade rules;
freight travels, competes for available reserves, and faces ordinary risk.
Unsold stocks survive the end of the window.

Local notices explain the realized yield and limiting cause; the map
uses dated radio observations outside the current city. Both the start
and end are reported without exact inventories or future expiry dates.

Paired simulation: 50 seeds × 60 days with and without harvest enabled,
using identical initial states and roads. Of 972 opportunity-days, 713
produced two extra food units, 53 produced one, and 206 produced none.
Total extra food: 1,479 units; actual water consumed: 766. Empty food
city-days fell from 359 to 278, cheap food city-days increased from 2,888
to 4,083, and NPC food deliveries increased from 7,597 to 7,825 units.
Later trajectories diverge through the economy; this is a policy comparison,
not a guarantee for each seed. Run `node scripts/simulate-harvest.mjs 50 60`
to reproduce. 69 rule tests pass. Provisional parameters, not final balance.

Next: make distant reports more useful for route and trade decisions without
disclosing live stock or granting guaranteed profits; continue atmospheric
city/event artwork and sound, persistent city uniqueness and player-strategy
simulations.

## Iteration 14 — selective, dated merchant intelligence

Market observations refer to actual reserves after production, emergencies,
and physical freight. Low supply relative to local demand creates a
shortage signal; high supply creates a surplus signal. Outstanding repair
parts/fire water and clinic demand count as commitments. The qualitative
thresholds are deliberately broader than quote tiers: no current number,
price, cargo size, guaranteed profit, or future end date is reported.

Each city can announce at most one good every two days; a seeded 70%
eligible-day broadcast chance and selection among equally important
candidates keep information incomplete. Changes in conditions (including
shortage/surplus easing) take priority, then new extremes, then reminders
after five days. Reception is local or one direct road away, normally
one day after the observation. New game day-zero observations are available
immediately. Unheard market reports older than four days and superseded
observations are not offered for fresh reception. Held history remains
in the bounded radio archive. Reloading, trading or listening cannot
resample the market. Physical simulation does not depend on the broadcasts.

On the map a distant city's existing goods row shows up to two recently
heard market signals with a good icon and observation date; selecting it
shows all fresh signals and its ordinary specialty. Older information
disappears from the map, not from the radio archive.

Simulation: 50 seeds × 60 elapsed days, including Day 0, gave 9,971 genuine
reports (2,211 shortage, 6,407 surplus, 1,353 easing). None were incorrect
at observation; 927/9,813 (9.45%) changed within one day and 1,642/9,492
(17.30%) differed three days later. A continuously listening Rust Town
player could receive 6,138 market reports over 3,050 town-days, about 2.0
daily, at most five in a single reception. No player trading in this
simulation; actual play can produce additional divergence. Reproduce with
`node scripts/simulate-market-rumors.mjs 50 60`. All 76 rule tests pass.

Next: make the settlements more recognizable and atmospheric through
distinct local environments and sound; continue player-strategy simulations
and economic balancing.

## Iteration 15 — settlement identity and environmental audio

Iron Wells, Ash Depot, Salt Flats and Cinder Crossing have their own
compressed scene and map portrait instead of reused illustrations/initials.
All eight settlements have a permanent landmark description aligned with
their economic specialization.

Sound is opt-in, with a single toggle on the city and map screens; it stops
when muted, the tab is hidden, or the game reaches bankruptcy. There is no
music or soundtrack. Three shared environmental loops represent the open
wasteland, industrial activity, and the oasis/wells, with a separate local
fire loop. A drought removes the water environment, severe illness makes
a settlement quiet, and a workshop breakdown reduces industrial noise.
Recovery restores the ordinary environment. Only current, physically
observable local events affect audio; the map and transit screens use
the generic wind loop and never expose hidden information. Audio is
presentation only, not a new random roll or economic mechanic.

The initial audio assets are short crossfaded MP3 loops. More site-specific
sounds, radio static, and dynamic event-specific artwork can be added in
later iterations. The original source images and private audio generation
working files are not shipped.

## Iteration 16 — notebook journal and readable report dates

Replaced the four original settlement backgrounds and portraits with
new, distinct WebP artwork aligned with their resource specializations.
All eight settlements now use the same optimized asset format.

Map markers and selected-market intelligence show an observation's age
(Today, Yesterday, n days ago) rather than cryptic D0/D1 labels. The
original observation day remains available in detailed views and tooltips;
the zero-based simulation clock and the actual availability/delay rules
are unchanged.

The travel journal is a ruled paper notebook with a fixed header and
scrolling content. Notes are grouped by day, most recent day first, with
the actions in their original chronological sequence inside each day.
The separate radio archive retains individual observed dates, and the
journal's existing 300-entry retention target now keeps entire retained
days rather than cutting off an arbitrary entry midway through a day.

## Iteration 17 — barter by qualitative market signals

The city trade interface no longer renders numeric buy/sell quotes,
selected-stack values, basket totals or the amount by which an offer
falls short. The TAKE and GIVE zones are labelled without values.
The underlying per-unit stock-based quotes, validation and exchange
are unchanged. A trader either accepts or rejects the proposed basket;
quantities remain visible, and disabled-item tooltips explain stock
constraints without exposing price. The existing red (cheap) / green
(expensive) / neutral (ordinary or mixed) contours are retained.
The current-city map markers also no longer disclose the exact price
representations.

## Pending — visible consequences in settlement artwork

- [ ] Generate event-specific variants of settlement backgrounds,
  preserving the recognizable layout and landmarks of each place.
- [ ] Show the physical consequences of drought, fire, illness,
  industrial failure and recovery at the affected city.
- [ ] Derive visual state from active events and actual recovery;
  never expose an unobserved distant event or roll a cosmetic event.
- [ ] Keep images optimized, handle simultaneous events and respect
  the existing no-music, environmental-sound-only direction.

## Iteration 18 — one travel notebook

The ruled notebook combines travel notes and archived radio observations.
A day starts with “Day N. Settlement.” Successful trips have no separate
technical log; actual ambush losses remain. Barters read “Exchanged X for Y.”
Each intercepted report is a short, self-contained English sentence or
paragraph, with location and direction in the text instead of a separate
heading. Reports appear in reception order before the day's actions.
Initial settlement and actual arrival automatically receive eligible local
broadcasts; the radio button still receives later broadcasts and opens the
same notebook. Reception day and settlement are recorded, independent of
observation time. The existing information restrictions remain unchanged.
Old saves recover reception batches when possible; unmatched historical
observations remain under “Earlier observations” without invented reception dates.
Direct road checks are worded as first-hand observations, not broadcasts.

## Pending — radio voices and fallible route knowledge

- [ ] Add individual click-to-play spoken radio transmissions to notebook
  entries (with atmospheric radio static, no music); retain readable text
  and never autoplay spoken messages.
- [x] Remove the red blocked-road marker and all advance UI disclosure of
  actual or previously reported road closure on the world map. The player
  should remember the report or consult the journal; road-reopening news
  remains important.
- [x] Replace the cost-free gate check and rejected departure with a failed
  journey when the road is actually blocked: consume travel rations and
  advance days, then return the player to the departure city. Define the
  time/ration cost, guard payment and events along the failed trip
  consistently; persist the outcome and write a short first-hand note.
  Do not let hiring guards, route inspection, or disabled controls reveal
  closure for free. NPC freight still follows physical road availability.
- [x] Regression-test blocked/cleared routes, stale or missing news, failed
  travel, rations and elapsed days, reload, and repeated callbacks.

## Iteration 19 — one page per day

The visible calendar starts at Day 1 throughout the journal, settlement and
map, including report dates. The seeded zero-based clock, observation ages
and saved ticks are unchanged. The Radio intercept control is gone: local
reports are automatically recorded on arrival, waiting a day, or returning
to a city, with the existing range and availability rules.

The notebook is a portrait-oriented ruled sheet, not a framed dialog.
Opening shows only the current day. Back/Next at the lower corners move
between retained days with entries; days spent entirely in transit are
skipped. Legacy observations with unknown reception dates are accessible
on a separate older page, rather than mixed into today. The close control
is on the sheet itself, with no separate Travel log heading.

Distinct short, non-musical paper-turn and notebook-close foley assets are
played on the corresponding actions when the existing game sound toggle is
on. They are not ambient loops and never autoplay; the mute toggle continues
to silence all game audio. No music.

## Iteration 20 — instant local bulletins and tactile interaction

Radio publications are now immediately available on the observation day,
including the start and end of events, freight losses and merchant rumors.
Older saves unlock broadcasts still scheduled under the previous one-day
delay. The journal receives all eligible local news automatically; already
heard, still-relevant event, market and caravan observations are repeated on
a new city/day page. Superseded event starts, expired sightings and expired
market rumors are not repeated, nor are old already-heard one-off losses
or event endings. Reopening the same journal, returning from the map and
reloading cannot duplicate a report on the same city/day. The underlying
knowledge archive still stores unique broadcasts only. No visibility beyond
adjacent roads/settlements and no change to the random generation of news.

The notebook also plays a distinct book-opening sound. Market and inventory
selections, including returning goods from TAKE/GIVE, now play a short tactile
sound for each valid click. All four interaction sounds respect the master
sound toggle and are not music.

- [ ] Later: stagger individual radio receptions by short real-time intervals
  after entering a settlement, without advancing simulation days or rerolling
  broadcasts. Keep journal entry dates and saved reception state consistent.

## Iteration 21 — continuous field desk

The journal is now a permanent ruled notebook to the left of the city, world
map and escort negotiation. Only the right-hand scene changes; the Journal
button and notebook close control are gone. Back/Next and the master sound
toggle share a fixed paper footer. The notebook retains its selected page
when changing scenes on the same day and returns to the latest page on a new
day. Page turns and item selections retain their foley; opening/closing
foley is no longer triggered because there is no notebook dialog.

Each pane scrolls independently. On narrow portrait phones the notebook is
above the scene, and maps retain a readable, internally pannable canvas.
Route details scroll separately from departure controls. Travel, robbery
and bankruptcy remain full-screen transitions; the arrival day's journal
appears only once travel has completed.

## Iteration 22 — geographic map and notebook intelligence

The map no longer repeats the notebook's current day/city, caravan ledger,
caravan sightings, city events, stock/price signals, or dated merchant rumors.
Every settlement, including the current one, always shows its usual production
specialties. Known blocked passages and the selected route's operational
details remain available, including travel duration and estimated danger.
Travel still consumes one Food or Water per day, shown in plain terms when a
route is selected rather than as a separate Rations counter. Simulation,
radio reception, caravan movements, and saved observations are unchanged.
Journal entries start with a dash and wrapped lines align with the entry text.

## Iteration 23 — journal, map and barter on one desk

The main scene is now three permanent panels: the notebook, the full portrait
world graph, and the current settlement's barter. The existing terrain and
coordinates rotate together; road connectivity, costs and time are unchanged.
The selected route's details and escort offer live below the map. A pending
barter must be executed or cleared before departure. On smaller viewports
the same panels flow down the page; travel, robbery and bankruptcy retain
their full-screen transitions.

Four reusable personal tokens (raiders, rangers, washout, caravan) can be
dragged onto any road or selected and placed with a click/tap. A placed token
can be relocated, removed via the tray, or returned by dragging. Their marking
dates are saved, and older markings fade without being erased automatically.
Tokens are the player's own interpretation of the notebook: they do not
reveal, validate or alter true events, danger, route closure, freight or
economy. No automatic placement or relocation, even when the real situation
changes. A new game starts with an empty map.


## Iteration 24 — paid uncertainty, strategy balance and autonomous freight

A proposed road crossing and guard quote no longer inspect actual closure.
Reserve all route provisions and pay an accepted escort before departing.
For any washout encountered before the arrival day, spend the originally
quoted number of days and return to the origin with no refund, even if the
road reopens during that attempt. The usual single encounter roll still
applies. Record the actual observation day; disclose the failed attempt in
the arrival notebook. Relevant late closure/reopening reports are dated,
rather than displayed automatically on the map. Travel and its consequences
remain committed before animation, including reloads.

The player and simulation now use the same pure start, exchange, rest,
bankruptcy and trip functions. See [BALANCE.md](BALANCE.md) for the seeded
3,000-party benchmark and the 80-world economic comparison, policy limits
and the parameters adjusted from the preceding iteration.

Recent actual cargo-bearing movements increase hidden corridor activity
which decays by 25% per day. Raid onset chance and the choice of an eligible
road depend on recent traffic and cargo value, not player markers or public
radio reception. Active ranger patrols exclude roads from new raid selection.
Scarce maintenance scrap makes workshop failures more likely at the affected
industrial site; stored combustible stock and critically low water weight
fire location. Weather remains an external seeded shock.

Each city still owns at most one active convoy. Persistent outfit profiles
choose routes with different risk tolerance; stale orders, stale local road
watch and physical delivery delay can produce mistaken contracts. Convoys
pay actual warehouse food/water logistics supplies and optional ammunition
escort expense at dispatch. A completely lost shipment disables that outfit
until it can fund a replacement using two real scrap units above maintenance
and local reserves. Statistics and cargo survive saves. Queued cargo may
be redirected after four waiting days. No autonomous NPC wallet or monetary
profit system has been introduced; city warehouse sponsorship and finite
equipment are the operating capital model.

Next: redesign the single desk layout according to the player's upcoming
brief. Delayed radio delivery, spoken reports and dynamic scene variants
remain in the backlog; no new screens in this iteration.


## Iteration 25 — physical planning table and exact merchant price signals

The merchant's observation is now classified by the same next-unit market
buy quote as the colored goods: price 1 (red) is abundant, price 4 (green,
including sold-out stock) is scarce, price 2 is adequate. Recovery notices
remain valid as changes from an earlier extreme. The two-day city cooldown,
seeded broadcast chance, and occasional reminder rule remain. A newsworthy
shortage and surplus may be reported together; no second routine reminder.
Observations are dated and are not continuously updated after player barter.

The main planning surface is one natural wood tabletop with a parchment
world map across the left and center and the journal lying over its blank
left half. On desktop the journal spans 10% to 90% of the screen height;
the uncovered right portion holds all eight aerial settlement drawings,
thirteen roads, the personal map tokens and route controls. Selecting a
settlement highlights its drawing and original route. The city market
remains immediately accessible at the right. On tablets trade flows below
the planning surface and on narrow phones the journal sits above the map
to avoid blocking interactive roads. No topology, travel or barter changes.


## Iteration 26 — meaningful trading risk and travel on the map

Player feedback identified a stronger blind strategy than the prior random
baseline: circle the four northern/central towns and trade cheap/expensive
goods without using radio intelligence. The new fixed-cycle and uninformed
policies benchmark this case. See [BALANCE.md](BALANCE.md) for paired
results, cargo-dependent provisions, more concentrated raider pressure,
additional gangs, more useful patrols and revised escort price/losses.
The player can still choose any direct road, including a known danger;
ordinary road risks and the underlying trade prices are not arbitrarily raised.

A successful Barter click plays its own short dry physical exchange
sound, respecting Game sound and using the existing immediately triggered
predecoded effect path. Rejected or disabled offers make no success sound.

Travel no longer replaces the tabletop. The player's dot follows the
actual road line over about 1.9 seconds for a one-day route (longer for
longer roads). A failed crossing visibly turns back. The departing day's
notebook and market remain in place, with map/market actions locked during
transit; the resolved arrival and any robbery are revealed afterward.
The existing robbery and bankruptcy presentation remains. The outcome
and presentation metadata are persisted before movement; reload cannot
reroll the journey, consume supplies twice or duplicate radio reception.
Older in-transit saves without presentation data finish once without
replaying a guessed route.

## Iteration 27 — printed automotive road atlas

The planning map is a worn, folded road-atlas sheet with subdued printed
terrain, uneven paper edges and a bent corner, lying at a slight angle on
the wooden desk. The playable road network is drawn in a solid, double-line
highway style and the eight settlement drawings are replaced with labeled
cartographic points. Permanent specialties remain visible above the points;
current and selected settlements and the selected route remain distinct.
Only the original thirteen graph edges are playable. The road layer shares
the sheet's rotation; pointer-based note placement uses the SVG's screen
transform to preserve accurate hit detection on the rotated, scrollable map.

## Iteration 28 — quieter tabletop and natural place names

The atlas tokens retain their physical glyphs without the extra rectangular
palette tiles or browser focus rectangles. A focused city or token is
identified by its own mark; the road target remains highlighted during a
drag. The journal uses black left/right arrows with accessible Back/Next
labels and the existing page-turn sound, worn paper and a rubbed cover.
The barter pane no longer prompts for an empty offer or has a Clear offer
button; individual goods in TAKE/GIVE remain removable by clicking.

The eight place names are now Benton, Mill Creek, Wells, Hawthorne,
Cottonwood, Fairview, Alkali and Cedar Junction, respectively replacing
Rust Town, Metal Hill, Iron Wells, Ash Depot, Dusty Oasis, Bottle Cap
Canyon, Salt Flats and Cinder Crossing. All map IDs, cities, specialization,
roads, stock and event identities remain stable. Existing games update
the displayed names and historical journal prose upon loading, including
the departure snapshot of an unfinished trip.

## Iteration 29 — road encounter

An ambush now interrupts the travelling marker at the midpoint of the road.
The tabletop stays visible; a dark overlay lists stolen goods or confirms
that the escort repelled the attackers. Closing it resumes the journey:
an unguarded caravan has an equal chance of reaching its destination or
returning to its starting city. An escorted caravan loses no goods to
raiders and always completes an unblocked journey. Road closures remain a
separate reason to turn back. Travel supplies, time and escort payment are
charged once. The outcome and paused encounter are persisted, so reloading
cannot reroll the result. With sound enabled, the encounter plays its own
gunfire and spoken challenge (with an additional response for the escort).

## Iteration 30 — centered dialogs and random starting settlement

Road encounters and bankruptcy use the same centered translucent dialog
on desktop and mobile. A terminal loss retains the entire tabletop and
blocks interaction until New Game is selected. A new run draws its starting
settlement from all eight equally eligible towns using its own seeded RNG
stream; inventory generation remains unchanged and existing saved games
keep their city. The fixed-cycle headless strategy now approaches its loop
from any starting town before following the original cycle.

## Iteration 31 — journal heading and road information

The barter background no longer repeats the settlement name or landmark.
Every dated notebook page centers the description of its own settlement
immediately below the day and town. Route selection and escort hiring no
longer display numeric ambush estimates; travel supplies, duration and
escort payment are still shown, and the internal risk model is unchanged.
The harvest forecast retains its conditional wording but drops the
redundant final disclaimer, including on older journal pages.

## Iteration 32 — routine ranger patrols and notebook relevance

New games start with a reported patrol along a road adjacent to the starting
town. Rangers independently patrol eligible roads as well as responding to
ended raids; no more than three patrols coexist. Road baseline risk rises by
two percentage points, with patrols retaining their 65% risk reduction.
Reports are local and dated, and the player still places map tokens manually.
Successful barter no longer creates notebook entries; older barter entries
are hidden without deleting saved history. The market's static production
and import labels move into natural-language settlement descriptions in
the notebook. Map specialization icons and live market conditions remain.

## Iteration 33 — map and notebook clarity

The current city has an unmistakable green location mark; the orange
selection remains the destination and the travelling dot takes over while
on the road. The map no longer exposes settlement production icons. The
barter pane uses a solid dark surface instead of settlement artwork, with
local event notices and goods retained. Market bulletins use shorter,
day-stable varied sentences for shortages, surplus and recovery, including
grouped goods and historical reports. Ranger announcements describe
patrolling without explaining the gameplay risk modifier.

## Iteration 34 — trading directly on the tabletop

The barter area has no solid surface, frame or shadow of its own; stock
and inventory sit on the shared wood, with unobtrusive empty offer zones.
This is preparation for illustrated trade cards, not a change to the
goods or the rules. The exchange button shows a handshake instead of
visible text, with its accessible name and validation preserved. A
successful exchange plays the original click and the spoken "Deal!"
together from a single preloaded effect. Invalid offers produce no
confirmation; item-selection sounds and the main sound toggle remain.

## Iteration 35 — three trading zones

The market sits at the top, both offer trays and the handshake are grouped
in the middle, and the player inventory sits at the bottom of the table.
The exchange stays in normal flow so crowded offers and local event notices
can expand and scroll instead of overlapping. An invalid offer is indicated
by the disabled handshake alone, without a rejection sentence. Existing
goods, valuation contours and audio are unchanged.

## Iteration 36 — physical photographic commodity cards

All six trade goods have matching worn photographic cards with an exact
quantity in the upper corner. Multiple units form a compact offset stack;
the visible stack depth is capped at six cards to preserve the layout.
The top market, two offer trays and player inventory use the same art and
interactions. Price/shortage/surplus contours and price labels are removed
from the card UI: players inspect stock counts and the journal, while the
existing marginal quote model still validates offers. A sold-out or otherwise
unavailable card retains its quantity and cannot be selected.

## Iteration 37 — a quieter trading desk

All visible goods, including escort fees and stolen cargo, use the same
photographic card art. The former large commodity icon PNGs are removed.
The two offer trays retain their left/right positions and full interaction
but have no visible labels or drop-zone outlines. Market observations about
the settlement in which they were received are no longer written in the
journal; redundant historical entries are hidden by their reception city.
Reports from other settlements and local incidents remain available.
Sound is enabled by default, attempts autoplay where permitted, and starts
on the first ordinary game interaction otherwise. An explicit mute choice
is remembered across reloads.

## Iteration 38 — the notebook is the news source

Move the local crisis details (drought, workshops, epidemics, fires,
harvests and their recovery) out of the barter area. Local first-hand
observations record the actual needs, treatment or damage on arrival and
after resting, even if the event began earlier. Neighboring settlements
provide only their radio reports, including previously unheard ongoing
crises explicitly dated to their original broadcast. No remote stock or
private event progress is revealed. Keep historical observations fixed.
Remove inbound and warehouse-delivery banners from the trading table;
road/caravan reports remain in the notebook.

## Iteration 39 — varied found-supply photographs

Replace the six labeled commodity card faces with eighteen distinct
photographs of worn, recognizable supplies (three per good). All variants
are economically identical. Give each physical card a small left/right
tilt and an artwork choice derived from its pile and unit index, independent
of simulation RNG. Moving cards into an offer keeps their appearance and
reveals the next card. Increase the face size within the existing trading
pane, keeping exact stack counts in the upper corner and readable accessible
names/tooltips. Use the same new artwork for compact escort and loss lists.

## Iteration 40 — physical map miniatures

Replace the four personal road-note badges with transparent painted
miniatures: a bandit, ranger, broken road segment and cargo truck.
They cast a small shadow on the atlas and in the tray. Keep both drag/drop
and select-and-click placement or corrections; click again or press Escape
to deselect, drag an existing figure back to the tray to remove it.
Remove the explanatory prompt line, cancel/remove buttons, and instruction
tooltips. Maintain keyboard access to click placement, road-note age,
persistence and the separation between notes and actual world events.
