# World events — causes, not independent random modifiers

Design principle: **random causes, predictable causal consequences**.
Player decisions change exposure and resilience, not the laws of the world.
A disaster can destroy several assets at once; a favorable situation creates
an opportunity which still requires time, resources, and an actual trade.

## Implemented: drought

- A new game starts with a drought in one randomly selected city outside the
  starting city. An existing save receives its first event on the next day.
- After an event ends, each subsequent eligible day has a 25% chance to start
  another drought in a random city. At most one drought is active at once. A separate road washout can coexist.
- Start day, affected city, and duration are generated deterministically from
  the game's seed. Duration is 2–4 days, inclusive; the ending day is exclusive.
- Dry wells and failed crops destroy half of local food and water reserves at
  onset (rounded down) and halve production during the event. Demand continues.
  Prices are derived from the remaining stock and local demand.
- The local city reports firsthand drought effects. Remote cities appear
  affected on the map after the player intercepts a dated radio report. The
  player sees no exact end date.
- When the event ends, normal production resumes, but lost stock is not
  restored. The closing report stays visible for one day.
- Waiting and both types of travel advance the same world clock. Each trip
  advances one day per unit of road length, even if attacked; animation callbacks
  only display the already committed outcome. Loading a save does not advance it.
- Prices retain the three barter tiers but are now entirely stock-derived.
  NPC deliveries now replenish depleted cities over actual roads.

## Implemented: road washout

- Heavy rain temporarily closes a single road in both directions.
- A new game starts with one closure; existing saves receive the first one on
  the next day. Later there is an 18% daily chance when no washout is active
  or just ended. It lasts 2–4 days; no exact expiry is shown.
- The map marks the blocked road in red with a cross, the radio carries a dated report, and both travel actions reject the route without spending cargo/time.
- Every single-road closure leaves a connected graph. The player can go
  around it, trade elsewhere, or wait. Repaired roads reopen automatically.
- A trip is committed at departure; closures that begin while its days
  elapse affect future departures, not the already committed trip.
- No artificial price penalty: disrupted freight leaves recipient cities
  with fewer goods. A caravan on a closed segment stops until it reopens;
  new departures and subsequent legs use open routes, including detours.
  Prices respond to actual stock, not the event tag.

## Implemented: raiders

- Up to two gangs can occupy different open, unpatrolled roads at once.
  Recent traffic determines which corridors attract gangs; see below.
  Raiders stay 4–7 days; the exact end date is not shown.
- Effective solo traveller hazard equals base risk + 50% of the remaining
  probability to 100%. The same hazard applies in either direction;
  ordinary road risks are unchanged.
- NPC basic escorts multiply this risk by 0.55; hired player escorts by 0.4.
  Each NPC freight leg rolls once at departure; player trips roll at
  departure, including trips lasting multiple days.
- Actual lost cargo is removed permanently. A city that misses supplies
  continues consuming stock and its prices follow actual scarcity.
- Player escort fee scales with length, baseline hazard and cargo value after
  ration reservation; reading news does not alter its price; escort reduces conditional loss severity too. Small cargo
  lots are discrete, so the loss may exceed a nominal fraction.
- Road watch radio reports and map warnings trace the cause only after reception. Loss reports are
  dated and show the route, good, quantity and intended recipient.
- Caravans detour around closures, but do not yet actively avoid raiders.
  The end of the event restores base risk, not lost goods.

## Implemented: industrial breakdown

- At most one workshop fails at a time; an eligible day has a 15% seeded
  chance of failure. A manufacturing specialty (fuel, ammo, scrap or
  medicine) is selected, not an unrelated city or price.
- Production of the affected good goes to zero, including emergency
  recovery production. Ordinary consumption and deliveries continue.
  New exports of the affected good stop; previously dispatched cargo
  is not teleported or cancelled.
- The workshop needs 4–7 scrap units as replacement parts. Each morning
  mechanics take available scrap above two days of ordinary consumption,
  reducing actual warehouse stock. Unfilled demand raises the freight
  target and subtracts from stock available for ordinary pricing. No
  fictitious price modifier or infinite shipment.
- Once all parts have been installed, work takes another 2–4 days.
  If roads are blocked or shipments lost, repair may stall indefinitely.
  Delivered/bartered parts are installed on the next daily update.
- Repair is complete when resources and labour are supplied, not on a
  pre-rolled calendar date. Normal production resumes; depleted stocks
  remain depleted. Ending and onset generate dated radio observations.
- Residents can observe remaining parts and stopped output in the city;
  on the map a remote workshop warning only appears after an intercept.

## Cause catalogue (implemented and proposed)

| Cause | Direct consequences | Secondary consequences | End / recovery |
| --- | --- | --- | --- |
| Flood / road washout (implemented) | One road becomes impassable | Deliveries are interrupted; connected settlements consume their stock | Road repaired or water recedes; restocking is gradual |
| Drought | Water production falls; crops fail | Food/water stocks decline; neighboring settlements receive more demand | Rain ends the drought; reservoirs and harvests need time |
| Raiders / caravan ambush (implemented) | Higher risk on a road; cargo may be lost | Destination receives fewer supplies and scarcity can grow | Raiders leave; surviving supplies and production replenish stock |
| Industrial breakdown (implemented) | Production and new exports stop; physical parts consumed | Scarcity spreads downstream; scrap imports compete with other demand | Parts delivered and installed; labour restores output |
| Epidemic (implemented) | Clinic consumes medicine; local specialty output drops | Convoy arrivals can spread illness; medicine shortages prolong it | Sufficient treatment lowers severity to zero; stock must recover |
| Good harvest | Food production rises | Local surplus and cheaper food, export opportunities | Surplus consumed or shipped; no gift of money |
| Workshop recovery | Fuel/scrap production resumes | More goods available for trading | Normal production resumes; no immediate wealth |

Events should not directly roll each price or road's risk. Causes modify stocks,
production, demand, or transport capacity. Prices and hazards are derived from
that resulting state. Durations and location are random, not the underlying
laws. Cascades may overlap; long-lived shortages outlast the initiating event.

## Information and uncertainty

The simulation produces historical observations, not a live mirror of its
hidden events. The settlement journal automatically receives all eligible local
broadcasts on the observation day. Only reports observed on that day appear
in the journal, grouped by affected city or road. Routine caravan sightings and
losses on the same route are summarized by cargo type; individual reports remain
in the intelligence archive for map estimates, including eligible older reports
heard on arrival. Days spent travelling do not receive fictional news entries. No report predicts the event expiry. The queue
retains the last 14 days (plus starts of still-active events); the archive
retains the last 200 unique reports, and the journal retains approximately
300 entries, keeping whole days.

- Baseline danger is always available. A received raid report raises the
  **estimate**, not the actual hazard; real danger already changed when the
  raiders arrived. Until a new report arrives, the estimate may be stale.
- An all-clear report restores the baseline estimate. A new unseen raid can
  still make the actual hazard greater. Guard payment is based on baseline
  danger so neither reading nor hidden threats alter the price; guards
  reduce actual hazard and conditional losses regardless of player intel.
- Local drought can be observed directly. Remote drought, breakdown, epidemic and raid markers
  are based on received reports, with dates where appropriate.
- Iteration 11 supersedes public remote data: radio is limited to the current
  and directly adjacent settlements, and roads touching the current one.
  Only dated heard sightings appear on the map; remote live stocks are hidden.
  Gate checks discover direct road closures without spending rations.
- The travel journal records committed trades, rest, trips and outcomes,
  and radio reception. Opening archive/journal does not advance time.

## Proposed map expansion

Implemented in iteration 3: eight settlements, thirteen bidirectional routes
with several loops; city specialization, distance, and risk matter more than raw size.
Allow alternative routes of different cost and risk. Avoid designing a map
where one random road closure necessarily traps the player. Keep topology
data-driven, not hard-coded in the UI. Revisit the numbers after playtests.

## Balancing asymmetry

Negative causes may affect several connected systems and create cascading
losses. Positive causes increase capacity or offer an advantage, not automatic
wealth. Recovery is slower than damage: stocks can be lost in one incident
but must be restored by production or trade. Prudence reduces exposure
(reserves, routes, guards); it cannot eliminate all risk. Tune frequencies,
severity, costs, and recovery using seeded simulations, not arbitrary penalties.

## Epidemic: resource-dependent recovery and physical propagation

The fictional illness is an abstract severity index, not a medical model.
It starts through a seeded 8% eligible-day roll when no other outbreak
remains in the event list; low food/water stocks weight selection. An
initial outbreak has severity 3–4, a convoy-introduced one severity 2.
On each following day, the clinic consumes up to two actual medicine
units. Two units reduce severity by one; zero increases it by two. One
unit stabilizes the outbreak except when food or water stocks are at most
three, when severity rises by one. Severity is capped at six, and reaching
zero ends the event. Recovery does not replace missing goods.

Local specialty production is reduced by one unit, or two at severity
four or greater; ordinary reserve-rebuilding bonuses are suspended.
Drought and workshop failures remain effective at the same time.
When a caravan departs an affected city, its leg stores exposure severity.
Only physical arrival at another settlement can cause transmission, with
a seeded probability of 10% plus 3% per exposure point. It does not repeat
during waiting or unloading. An outbreak is not duplicated in an already
affected city or on the day of recovery. Players are not infected in this
iteration; the only direct external transmission mechanism is NPC freight.

Clinic notices report treatment and stock in the city. Reports of onset
and recovery travel via radio, including origin of convoy-linked cases.
The local background tint responds to severity; remote markers need
intercepted observations. Original event artwork and audio remain planned.

## Ranger patrols and bidirectional risk reports

Rangers patrol independently of raids. A new game starts with one patrol
on an open road adjacent to the starting settlement. On later days, with
fewer than three active patrols, a routine patrol may start (always if none
exist, otherwise 42% per day). Open roads without raids or patrols are
eligible; traffic gently weights the selection. When a raid ends, a seeded
ranger victory (90% chance, subject to the same cap and eligibility) may
secure the road. Patrols last 4–7 days. Routine reports announce patrols,
not victories over raiders.
While occupied, the road cannot receive a new raid and its actual ambush
risk is 35% of its normal value (both directions, freight and solo trader).
Withdrawal restores baseline danger without refunding lost cargo. Both
the patrol and its withdrawal create local broadcast reports; until received,
player estimates can lag behind actual conditions. No guarantee of safety.

A ranger patrol or raid report first received after its observation day is
also written on the reception day's notebook page if it is the latest
reported threat status of an adjacent road. Its original report date is
explicit. An older withdrawal is recorded only when the notebook had the
corresponding active threat or patrol; superseded starts and routine old
market/caravan news are not replayed. This does not reveal the actual
unobserved patrol duration, modify spawn probabilities, or change risk.


## Warehouse fire: destructive shock and resource-dependent containment

On an eligible day a seeded 8% roll may ignite one warehouse in the world.
Candidates have at least one unit in either the food/medicine or fuel/ammo
warehouse. One seeded 50–75% loss rate applies to both stored goods,
rounded up to whole units. The ignition creates a 4–6 unit one-time water
requirement proportional to the rate. Starting the following day, available
water contributes to containment before workshop/clinic use and ordinary
production. If the outstanding requirement is not fully met, 25% (rounded up)
of each affected stored good burns that day. Once it is met, burning stops.
No additional random roll determines loss or containment. Recovery never
returns destroyed goods; existing production, trade and imports rebuild stock.

Burning goods cannot be newly exported; other trades and production still
operate. Emergency water demand affects prices and freight. Drought and
road closures can prolong fires; lost medicine and water can compound an
epidemic's treatment shortage. One fire at a time is an initial balance limit.
The city notice displays accumulated losses and remaining water, while
neighboring towns can intercept dated onset and extinction reports describing
affected goods but not precise inventories, water requirements, or end dates.
The map relies on these observations for distant fires.

## Good growing conditions: a favorable capacity window

A seeded 12% eligible-day roll selects a food-producing city without an
active drought. One such event lasts 3–5 days; its actual expiry is private
world state. Near the end of every daily economy step, immediately before
freight, the city may produce up to two additional food units at the cost
of one water unit. Water is used only when stored yield is positive, and
only above a four-day ordinary reserve plus outstanding firefighting demand.
Drought, a burning food warehouse, or severe illness blocks the bonus;
mild illness limits it to one. Storage capacity can reduce or eliminate
extra yield. Thus a positive cause may yield nothing; an adverse cause
still has its ordinary destructive effect. On expiry the production
opportunity disappears, not the food previously produced. Radio reports
announce both ends of the window, scoped to the listener's local geography.

## Market rumors: observed consequences, not new world events

Merchant broadcasts sample actual city inventories after daily freight.
Reports contain the affected good, a qualitative condition and observation
day; changes from a previous reported shortage or surplus may generate
an easing announcement. No independent random price movement, fictional
cargo, or hidden expiry is introduced. Broadcast timing and coverage are
seeded and selective. A received rumor remains a historical observation
even if intervening deliveries, trade or events have already changed the
market. Observations are available the same day; a four-day observation age
limit governs new reception and map display. Older received reports stay
in the archive.
Previous discovery does not grant live remote knowledge.


## Iteration 24 — causal exposure and failed journeys (supersedes gate checks)

Previous descriptions of free road inspection or map-reported closure
markers are historical. The player is not warned automatically about
actual or previously reported washouts when selecting a road or negotiating
an escort. A committed attempt consumes the scheduled road length in days
and rations and any upfront escort fee. If a closure affects any departure
day before arrival, return to the originating settlement; reopening during
transit does not reverse the failed attempt. First-hand news records the
actual observation date and the notebook records the return and cost.
Late, relevant closure or reopening announcements may be recorded explicitly
with their actual dates. Freight still waits physically at blocked edges.

The real activity of both players and freight accumulates per undirected
road on actual departure / first open movement. Daily memory decay (25%)
causes unused routes to lose attractiveness. The new raid spawn chance is
7.5% plus 2.2 percentage points per maximum eligible corridor pressure
(trips + half the square root of cargo value, capped at 12; maximum 34%).
A raid chooses a road with weight 0.25 + pressure^1.6; no patrolled,
already raided or closed road is eligible, and at most two gangs coexist. Actual risk increases only
when a raid occurs. The player learns it through the same local reports,
not hidden live activity. Ordinary road hazards range from 12% to 21% before modifiers; an active
raid still raises probability and conditional loss substantially.

Drought and washout recurrence are 16% and 12% on eligible days after the
initial conditions; workshop failure 11%, fire 6%. Lack of scrap weights
the location of failure, while warehouse contents and dry conditions weight
fire selection. Epidemics and favorable harvest retain their existing
causal treatment and capacity rules. No event fabricates a price change.
