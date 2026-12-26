# Local stock economy and freight — iterations 5–7

Every city has six finite inventories (0–24 units per good). A city's
specialty produces 3 units/day; ordinary production is 1. Normal demand
is 1 unit/day, import needs consume 2. Ordinary producers can recover
an extra unit/day while their reserves are low; import deficits require
trade. Daily updates are deterministic once events and trades are known.

Initial quantities vary reproducibly by seed. Specialties start with
surpluses, import needs generally start scarce. Legacy price-only
markets are mapped to quantities consistent with their saved price tiers.

## Pricing and barter

- Stock <= 3 days of local demand: value 4.
- Stock >= 10 days of local demand: value 1.
- Otherwise: value 2.
- The market displays actual stock remaining and qualitative price contours; numeric quotes are internal.
- Each unit is priced at its own inventory boundary. Buying from stock n
  costs the same as selling that unit back into stock n-1. This prevents
  buy/sell round-trip profit even when a transaction crosses price tiers.
- Both sides' total value is validated internally; only acceptance is visible. No change is
  credited for overpayment, consistent with the existing barter rules.
- Barter transfers real units atomically. No arbitrary four-unit daily
  cap remains; actual stock and storage capacity constrain transactions.
- If no ration can be purchased with all sellable cargo, and the player
  has none, bankruptcy occurs rather than leaving a dead-end screen.

Drought destroys half of existing food/water stock at onset and reduces
their daily production by half (integer-rounded). Prices are never
overridden by the event. Afterward production resumes at normal rates,
but stocks remain depleted and need time or trade to recover.

## NPC freight

At the end of each daily stock update, existing caravans move one day along
their current leg, unload at their destination (as much as will fit), or
select their next open leg at a junction. A newly dispatched caravan first
advances on the following day. New games also dispatch at day zero.

Each exporting city can have at most one outstanding single-good caravan,
carrying up to four units from stock above an eight-day local reserve.
A city may dispatch a replacement as soon as its last caravan has delivered
all cargo or lost it completely, provided the usual stock and demand checks
pass. A delayed, partially unloaded, or partially robbed caravan still
occupies the originating city's slot. Older saves with several in-flight
shipments from a city retain their cargo and drain naturally before any
new dispatch from that city. Dispatches prioritize cities below six days
of local demand, counting outstanding shipments and
favoring shorter routes. This is a simplified supply-contract system, not
autonomous NPC wallets or profit-maximizing traders. Goods in transit cannot
be bought in either city. All warehouse-to-caravan transfers conserve units.

Road length determines travel time. A washed-out leg pauses progress until
repairs. Departures and next legs use a currently open path with differing risk tolerance (see iteration 24 below); detours take real extra time. Cargo which does not fit the destination
warehouse waits there until space is available. NPC caravans face one ambush roll per leg on the first open travel day;
with escorts their probability is 55% of the solo-trader road risk; unescorted outfits face 85%.
An ambush removes 50–100% of the shipment (integer-rounded), with loss
reports retained for three days. Freight operating costs are paid in physical resources at departure (see below);
freight trading by players is not implemented. Freight, losses and delivery reports survive
save/load; legacy worlds acquire freight during the next day.

Iteration 11 replaces omniscient manifests with intercepted local sightings.
A sighting reports direction and goods type, never actual quantity or position.
The local market displays heard inbound goods and observed warehouse deliveries
without convoy cargo counts; the map shows remote specialties, not live quotes.
Parameters are provisional; mass player-strategy simulations will tune them.

## One-time repair demand

A workshop failure blocks production and new exports of its specialty.
Mechanics require 4–7 real scrap units and consume them from city stock
above a two-day ordinary reserve. Unfilled parts are additional one-time
demand (not additional daily consumption). Freight targets and source
reserves include the unfilled quantity; scrap prices use stock minus
outstanding parts. Because both transaction directions traverse identical
stock boundaries, no same-city round-trip profit is introduced.

All goods actually sold or delivered remain in the warehouse until the
next daily repair step. A successful repair resumes ordinary production
and exports after labour; it does not add inventory or erase other causes.

## Recurring clinic demand

During an epidemic the clinic consumes up to two additional medicine
units from the actual warehouse before normal daily production and use.
Medicine prices compare stock to ordinary demand plus clinic demand.
Freight targets add three days of clinic demand (six units); an affected
exporter retains two extra clinic days (four units). Other goods still
use ordinary stock pricing, except existing workshop repair demand.
Trade and deliveries enter the same warehouses and can fund treatment on
a following day. No stock is created by the event or its recovery.

## Emergency water demand and warehouse loss

Fire destroys actual warehouse stock rather than imposing a price multiplier.
The city's outstanding containment water is subtracted from available water
for pricing (as with repair parts), added to freight destination targets and
retained by water exporters. Fire updates occur before industry, clinic,
normal production and freight; actual water supplied by barter or a caravan
is available on the next day. A fire does not interrupt unrelated exports,
but affected goods cannot be newly dispatched until containment. Existing
caravans continue following their normal routes. Fire can compound existing
drought or epidemic scarcity. Water spent and goods destroyed are never
refunded. Price quotes preserve stock-boundary symmetry.

## Favorable production opportunities

A harvest window can add at most two extra food units daily after
normal stock updates and before physical freight. One actual water
unit is consumed only when extra food can be stored. A four-day water
reserve and emergency fire requirement take priority. The outcome
depends on labour, drought, fire, water and warehouse capacity.
Prices respond solely to resulting real reserves. No special export
rule or scripted price move applies; competing shipments and player
trades come out of the same stock. An optional harvest-disabled control
in the daily engine is used by the paired simulation, not a player setting.

## Qualitative market information

A daily merchant observation uses goods available after essential
one-off commitments, compared with local ordinary demand (including
clinic demand for medicine). At most four days of demand indicates
scarcity; at least eight days indicates abundance; intermediate values
are adequate. These categories overlap the real price tiers and cannot
be used as a live quote. A previously broadcast extreme can be followed
by its easing. No report changes inventories, freight orders, quote
formulas, travel risk or random event streams; it only changes player
knowledge upon local reception.


## Iteration 24 — imperfect city-owned freight businesses

Every originating settlement has one persistent outfit. Its seeded
cautious/balanced/reckless route preference is stable; cautious planners
penalize perceived danger more than reckless planners. Knowledge of road
threats is local and one day old, independent of the player's radio archive;
the physical closure network remains known to freight dispatchers. These
outfits are not omniscient about remote inventory. Yesterday's orders specify
unfilled quantities; in-flight cargo and today's physical deliveries reduce
those orders, but changes from consumption, barter or new crises can render
the forecasts stale. A shipment may reach a full warehouse and waits;
after four queued days it can redirect to another stale order or return home.

At dispatch, purchase one actual food or water unit per two planned travel
days (rounded up) from the originating warehouse above its two-day local
reserve, honoring outstanding firefighting demand. The prepaid cost is an
abstract logistics expense (not a player travel ration); delays and subsequent
detours do not charge again. Cautious or balanced outfits can spend one
ammunition unit on escort protection only above a two-day local reserve.
All expenses are recorded separately from cargo and loss. A wholly lost
shipment is treated as loss of the cart: the outfit cannot dispatch until
its city can pay two scrap units above the ordinary two-day and repair
reserves, plus satisfy ordinary dispatch constraints. A replacement
increments its generation; partial losses do not create equipment.
No second caravan can launch while old cargo remains in flight.

This is an intentionally intermediate economic model: city-sponsored
freight, real warehouse operating resources, permanent losses and
equipment-dependent insolvency, not independent traders with personal
barter portfolios or fictitious currency. Interruption and failed contract
counts are auditable; cargo is never destroyed just to clear a city slot.
