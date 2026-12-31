# Economy

Six goods: Water, Rations, Fuel Cells, Charge Packs, Components, Medpacks. Each town has a finite
warehouse of 24 units per good. Stock is the source of truth for trading,
freight, crises, and rumors. Normal local production and demand are one unit
per day; specialties produce three ordinary units, four water/ration units or five fuel cells, and an import need consumes two. Normal self-sufficient goods recover depleted reserves gradually. Import-dependent fuel depots can refurbish cells when below three days of demand, unless industry or illness prevents this.

| Settlement | Special production | Main import need |
|---|---|---|
| Vardesh | Spare Parts | Fuel |
| Drelan | Spare Parts, Ammo | Food |
| Sarnuk | Water | Ammo |
| Kethram | Fuel | Medicine |
| Nerath | Water, Food | Spare Parts |
| Velnor | Food, Medicine | Fuel |
| Ashkar | Fuel, Ammo | Water |
| Tarnesh | Ammo, Medicine | Food |
| Rulven | Fuel | Medicine |
| Darsun | Ammo | Water |
| Eshvann | Food, Water | Fuel |
| Dorvek | Spare Parts, Medicine | Food |

The player learns the settlement identity from the notebook, not a live
specialty overlay.

## Quotes

The internal marginal barter value is 4 when usable stock is at most three
days of demand, 1 at ten or more, otherwise 2. Fuel is 4 at two days of demand or less, 1 at seven days or more, otherwise 2. Repair parts and fire
requirements reduce usable stock; clinic demand increases daily medicine
demand. No random price roll or saved price projection exists. Each unit
of a purchase is priced against its stock before removal; each unit sold
against stock after addition. Thus reversing a trade cannot create value.
The quote stays monotone as stock changes. A basket is accepted if delivered
value covers acquired value, inventories and free capacity are sufficient,
and the same good is not on both sides. Accepted goods physically move between
player and market; no time passes. The interface hides internal prices and
surplus/shortage colors. Current market stock is visible through card counts.

Cargo mark value uses the same marginal stock-unit price without pretending
the whole cargo could be sold to a single warehouse. It is used for guard
cost, robbery damage and traffic pressure, not for settling barter.

## Logistics and expenses

Every city may have one active freight caravan. It carries real goods out of
its source stock (up to 6 units), pays fuel/provisions/escort/replacement resources and follows
actual routes entirely within its current faction. A newly hostile leg is
turned back; a disconnected caravan can return or retarget. It can wait, be delayed, lose cargo or fail a contract.
A destroyed outfit cannot relaunch until its city can afford replacement.
Orders use outstanding demand, available reserves and shipments. NPCs do not
receive free resources or remote market UI advantages, but their logistics
policy is not identical to the independent human trader. Only departures on
the final delivery leg are reported, with an 85% publication chance. The
reported good may reach the destination after the printed travel time, but
storms, raids, capture or full warehouses can change that. An arrival adds
real goods before further daily consumption, rather than fixing a price.

Player travel spends one fuel cell per printed road-length day (1–3 on the current
map). Waiting does not cost fuel. Dust storms and glasswind delays consume
time but do not increase the planned fuel distance. The fee is spent at
departure, including a failed crossing or return. Cargo quantity does not
alter the fuel fee.

Water and rations have independent hidden clocks. Every third game day a
water unit is automatically consumed; every fourth game day a ration is
consumed. Acquiring an overdue supply from barter or a delivery reward
immediately consumes one unit and resets its corresponding timer. Nothing
is consumed by reading or trading unless a need is already due. Missing
supplies trigger persistent warnings; five game days without water or seven
without food are fatal. These are abstract game-balance parameters, not
realistic physiological times. A trip can end early if the player dies.
New games start with two water, two rations, five fuel cells, five medpacks
and three or four units of another commodity.

NPC freight uses a separate abstract logistics scale: one fuel cell per
two route-distance units, one water per four travel days, one ration per
five travel days, all rounded up and deducted from the source warehouse.
Every convoy reserves both provisions and fuel before dispatching, including
when its cargo is the same good.

Escort fee in internal units is the ceiling of
`0.12 * route days + 0.75 * base hazard + 0.015 * cargo mark value`.
The tender minimizes overpayment, then use of remaining survival supplies
(including fuel), then card count. It cannot spend fuel and provisions
reserved for the trip. Current regional weather changes departure travel time,
provisions and consequently the escort quote; pencil notes and hidden gang
activity do not. Arrival duration is committed when a leg starts.

## Distinct faction economies

| Policy | House Vareth | The Union |
|---|---|---|
| Export reserve | 8 days of demand | 8 days of demand |
| Freight routing risk weight | 1.10× | 0.90× |
| Escort risk threshold | 0.85× | 1.05× |
| Freight priority | Frontier Fuel/Ammo 1.25× | Crisis destination 1.20×; civilian goods otherwise 1.08× |
| Contract payout multipliers | .80, .90, .90, 1, 1, 1.10 | .55, .70, .85, 1, 1.20, 1.35 |
| Additional physical overhead | Frontline Fuel/Ammo requisition | Fuel/Spare Parts for local frontline emergencies |

House Vareth's centralized supply is steadier and more cautious, but consumes
resources even outside an immediate local crisis. The Union's flexible
local dispatch prioritizes civilian shortages, accepts more transport risk
and has a wider range of contract terms. Both keep the same export reserve
to avoid undermining civilian survival. Every
third elapsed day, after local production, each side can spend at most one
real unit from an eligible frontline warehouse, only above a three-day
subsistence reserve and any reserved repair parts. The Union spends only
during an active local crisis or nearby gang threat. No free stock, hidden
battle boost or automatic player preference is added. These overheads are
logged in the current day's faction expenses. An occupied settlement keeps
its goods and production, and immediately adopts its new owner's dispatch
and new-contract policy. Previously accepted contracts keep the existing
capture/escrow rules.

## Contracts, reputation and war

House Vareth has the first offensive initiative on day four and initially controls Vardesh, Drelan, Nerath, Velnor,
Rulven and Darsun; The Union controls Sarnuk, Kethram, Ashkar,
Tarnesh, Eshvann and Dorvek. Both produce all six goods. No neutral
territory exists; the trader starts independently in a random town with both
reputations at zero.

A settlement reachable within four travel days through accessible towns can post a request for 3–5 units of a genuinely
needed good when its local specialty surplus can cover the payment. Requests
expire, may be ignored without penalty, and at most two can be accepted at once.
Acceptance sets physical reward goods aside. The trader has six game days to
arrive and deliver the goods into the actual warehouse (capacity applies).
Delivery pays the reserved goods. Offers are generated with a 40% daily
chance per eligible town without an outstanding offer. Payment is drawn from the current owner’s policy below (an extra 0.10 for
frontline Fuel/Ammo), rounded to the nearest unit, minimum two.
Payment is limited to physically available specialty surplus above six units.
Equal unit counts are not necessarily equal economic value; travel and the
next market determine profit. Do not enforce a quota on players' actions.
Every delivery earns +12 with its requester and −8 with its rival; frontline
Fuel/Ammo earns +15 and costs −12 respectively. Four ordinary deliveries or
three strategic deliveries to one faction from neutral make its rival hostile
regardless of the number of towns it controls. Ordinary barter has no
reputation impact.
Failure to deliver on time costs 18 with the requester. If the destination falls
before the deadline, the order is voided without penalty. Unused escrow returns
to the warehouse up to its capacity; overflow is discarded. There are no cash
rewards or fictional strength points.

Each reputation is independent, bounded −100…100. At +30 a faction treats
the trader as an ally; at −30 or below, as hostile. Hostile gates prevent entry,
barter and new orders. A trader already inside hostile territory may leave
for an accessible neighbor; if stranded without a safe adjacent town, the
campaign ends in exile. Both factions can trust or hate the same trader.
A hostile reputation cannot currently be repaired through closed gates.
An accepted delivery to a newly hostile settlement or issuer is cancelled
without an additional reputation penalty; reserved payment returns to the
warehouse once. Its immutable record remains in the archive but hostile
delivery requests are hidden on every notebook page. Market rumors cross
only roads between cities under the same current faction. Capture and road
hazard broadcasts are separate from merchant market rumors.

From elapsed day four, factions alternate attack initiatives every two days.
An open frontier road, sufficient physical goods in the source and nearby
allied warehouses, and relative readiness determine whether a battle is
possible and its outcome. Attacks consume the six goods, defenses consume
available supplies, and captured towns keep their remaining warehouse stock
and production. Recent captures have a four-day grace period from recapture.
The campaign ends when one faction owns all twelve towns; the result reflects
the trader's relationship with the winner. Bankruptcy remains possible when
no provisions can be acquired. There is no artificial turn limit.

### Personal consequences

The starting crisis is a real seeded clinic outbreak with a funded, deliberately
low-payment contract; a different reachable market is short of Medicine too.
There is no forced quest or free scripted recovery. A player starts with at least
four Medicine units. Aid provenance tracks *within* existing warehouse stock:
trade and deliveries tag goods, buybacks and other withdrawals remove tags,
and only marginal goods actually used in effective clinical treatment (not necessarily the end of an outbreak), completed repair, fire
containment, or a verified one-day food/water reserve earn civic recognition.
Tracked military supplies count only when materially consumed in combat, not
merely delivered. The final summary reports contribution, never attributes
conquest solely to player aid. These counters neither create goods nor change
prices. Issued objects have no barter value.


### Opening hometown

The new campaign begins with a real local epidemic, medicine stock of zero
and depleted exchangeable reserves. A neighboring, reachable market has a
stocked export good and also needs medicine. Both quotes use the normal
marginal market formula; there is no hidden discount or guaranteed future
profit. A four-pack local clinic request has modest payment of two units,
reserved from the actual home stock. Completing it transfers real goods,
sets no political reputation delta, and subsequent treatment alone credits
civic aid. Ignoring it or letting it lapse is not a faction offense.
Ordinary local barter can help the same clinic; no scripted charity
requirement. Changes to market inventory or travel hazards can alter the
choice.

## Paid road services

A road annotation is never an order. In the road menu, the player may instead
confirm a paid service. Costs leave the inventory immediately, cannot be
refunded, and are not minted as city warehouse goods. The next daily step
resolves work before military logistics and freight; active roads affect NPC
and player traffic through the same hazard functions.

| Service | Cost | Window and conditions |
| --- | --- | --- |
| Fund patrol | Ammo ×2, Fuel ×1 | Four days, same-faction local road; can displace an existing raid with 72% chance, subject to capacity |
| Disrupt freight | Ammo ×2, Food ×1 | Three days, same-faction road; 75% chance if no patrol or rival gang and capacity available |

Both endpoints of commissioned roads must be accessible to the trader.
The atlas also forbids selecting hostile settlements or editing notes on
roads that touch them. Previously drawn pencil annotations stay on paper.
Leaving a currently hostile occupied city for an accessible neighbor remains
legal.

One outstanding job globally. Patrols require an adjacent edge; sabotage can reach
a road touching a neighboring settlement. The menu never reveals hidden
live hazards or cargo. A failed job still costs goods. A successful raid has an independent 55% chance of exposure, reducing relations
with the factions controlling its endpoints at resolution by 14 each.
No positive reputation for sabotage; no stolen cargo paid to the trader.
Road work cannot guarantee interruption of a particular caravan. A raid
may miss, an outfit might use a detour, and an existing convoy may already
have passed its ambush check. Patrols never cross a hostile faction boundary. Regional storms and swarms replace paid road closures and clearing services. Glasswind consumes one real Spare Parts unit when carried, otherwise adds one day of provisions and time. Sporefall and glasswind also create real daily medicine and spare-parts consumption in affected towns.

New delivery offers are broadcast and accepted only while the trader stands in a settlement controlled by the issuing faction. Previously accepted deliveries remain in the journal and keep their escrow and expiry across a neutral border crossing; ordinary hostility, capture and deadline rules still apply.
