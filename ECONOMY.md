# Economy

Six goods: Water, Food, Fuel, Ammo, Spare Parts, Medicine. Each town has a finite
warehouse of 24 units per good. Stock is the source of truth for trading,
freight, crises, and rumors. Normal local production and demand are one unit
per day; a specialty produces three and an import need consumes two. Normal
self-sufficient goods recover depleted reserves gradually.

| Settlement | Special production | Main import need |
|---|---|---|
| Benton | Spare Parts | Fuel |
| Mill Creek | Spare Parts, Ammo | Food |
| Wells | Water | Ammo |
| Hawthorne | Fuel | Medicine |
| Cottonwood | Water, Food | Spare Parts |
| Fairview | Food, Medicine | Fuel |
| Alkali | Fuel | Water |
| Cedar Junction | Ammo, Medicine | Food |

The player learns the settlement identity from the notebook, not a live
specialty overlay.

## Quotes

The internal marginal barter value is 4 when usable stock is at most three
days of demand, 1 at ten or more, otherwise 2. Repair parts and fire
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
its source stock, pays provisions/escort/replacement resources and follows
actual routes. It can wait, be delayed, lose cargo or fail a contract.
A destroyed outfit cannot relaunch until its city can afford replacement.
Orders use outstanding demand, available reserves and shipments. NPCs do not
receive free resources or remote market UI advantages, but their logistics
policy is not identical to the independent human trader.

Player travel spends one water or food per day for the first 24 units of
commercial cargo, plus one per additional 24. Waiting consumes one provision.
Escort fee in internal units is the ceiling of
`0.12 * route days + 0.75 * base hazard + 0.015 * cargo mark value`.
The tender minimizes overpayment, then use of remaining provisions, then card
count. It cannot spend provisions reserved for the trip. The physical hazard
or learned intelligence never changes the quote. A washout spends supplies
and any agreed escort fee even when the trader returns.

Bankruptcy occurs when the trader has no provisions and cannot barter for one
locally. There is no artificial turn limit or implemented victory target.
