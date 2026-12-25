# World events — causes, not independent random modifiers

Design principle: **random causes, predictable causal consequences**.
Player decisions change exposure and resilience, not the laws of the world.
A disaster can destroy several assets at once; a favorable situation creates
an opportunity which still requires time, resources, and an actual trade.

## Implemented prototype: drought

- A new game starts with a drought in one randomly selected city outside the
  starting city. An existing save receives its first event on the next day.
- After an event ends, each subsequent eligible day has a 25% chance to start
  another drought in a random city. At most one drought is active at once. A separate road washout can coexist.
- Start day, affected city, and duration are generated deterministically from
  the game's seed. Duration is 2–4 days, inclusive; the ending day is exclusive.
- Dry wells and failed crops raise both water and food to barter value 4
  (ordinary value 2). These prices remain affected throughout the event,
  even when the temporary underlying market changes.
- The city header reports the cause, city, and visible effects. The map
  marks the affected city. The player sees no exact end date.
- When the event ends, its price overlay is removed. The closing report
  stays visible for one day. No extra price roll is triggered by the report.
- Waiting and both types of travel advance the same world clock. Each trip
  advances one day per unit of road length, even if attacked; animation callbacks
  only display the already committed outcome. Loading a save does not advance it.
- This is a prototype: the current barter system still uses price tiers
  and old random background price changes. There are not yet actual
  local stocks, weather simulation, or supply-chain recovery.

## Implemented: road washout

- Heavy rain temporarily closes a single road in both directions.
- A new game starts with one closure; existing saves receive the first one on
  the next day. Later there is an 18% daily chance when no washout is active
  or just ended. It lasts 2–4 days; no exact expiry is shown.
- The map marks the blocked road in red with a cross, the city displays a
  report, and both travel actions reject the route without spending cargo/time.
- Every single-road closure leaves a connected graph. The player can go
  around it, trade elsewhere, or wait. Repaired roads reopen automatically.
- A trip is committed at departure; closures that begin while its days
  elapse affect future departures, not the already committed trip.
- No artificial price penalty yet: disrupted deliveries will affect stocks
  once the supply model exists.

## Proposed next causes (not implemented)

| Cause | Direct consequences | Secondary consequences | End / recovery |
| --- | --- | --- | --- |
| Flood / road washout (next: economic effects) | One road becomes impassable | Deliveries are interrupted; connected settlements consume their stock | Road repaired or water recedes; restocking is gradual |
| Drought | Water production falls; crops fail | Food/water stocks decline; neighboring settlements receive more demand | Rain ends the drought; reservoirs and harvests need time |
| Caravan ambush | A shipment is lost | Destination has shortages, traders choose other routes | Security improves, surviving supply routes replenish stock |
| Epidemic | Demand for medicine rises | Labor and production decline | Outbreak subsides; normal production returns slowly |
| Good harvest | Food production rises | Local surplus and cheaper food, export opportunities | Surplus consumed or shipped; no gift of money |
| Workshop recovery | Fuel/scrap production resumes | More goods available for trading | Normal production resumes; no immediate wealth |

Events should not directly roll each price or road's risk. Causes modify stocks,
production, demand, or transport capacity. Prices and hazards are derived from
that resulting state. Durations and location are random, not the underlying
laws. Cascades may overlap; long-lived shortages outlast the initiating event.

## Information and uncertainty

For the prototype all event reports are public and accurate. Later:

- In a city: firsthand observation (current local stocks and prices);
- On the map: reports from traders, annotated with the day received;
- Nearby cities: reports may be delayed; distant conditions can be unknown.
- No exact end dates or future RNG outcomes. A rumor is information, not a
  guaranteed future condition. A player can choose to scout or wait.
- Visible closure indicators belong to individual roads, not whole cities.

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
