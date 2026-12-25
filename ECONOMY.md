# Local stock economy — iteration 5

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
- The market displays actual stock remaining and the next unit's price.
- Each unit is priced at its own inventory boundary. Buying from stock n
  costs the same as selling that unit back into stock n-1. This prevents
  buy/sell round-trip profit even when a transaction crosses price tiers.
- Both sides' total value is visible before committing. No change is
  credited for overpayment, consistent with the existing barter rules.
- Barter transfers real units atomically. No arbitrary four-unit daily
  cap remains; actual stock and storage capacity constrain transactions.
- If no ration can be purchased with all sellable cargo, and the player
  has none, bankruptcy occurs rather than leaving a dead-end screen.

Drought destroys half of existing food/water stock at onset and reduces
their daily production by half (integer-rounded). Prices are never
overridden by the event. Afterward production resumes at normal rates,
but stocks remain depleted and need time or trade to recover.

Next: actual NPC shipments, inventory in transit, detours and delayed
deliveries. Until then, cities with import deficits depend on player
trade and may run out of certain goods. The numbers are provisional;
mass player-strategy simulations will tune them later.
