# Current economy

Six goods are displayed as Supplies, Textiles, Fuel Cells, Ammo, Components
and Medpacks. Their internal keys remain water, food, fuel, ammo, scrap and
medicine to preserve saves. There is no currency; stock-dependent quotes
are internal valuations.

A city warehouse has finite capacity per good. Production, consumption,
crises, freight, barter, gifts and deliveries mutate real stocks. A convoy
only supplies its destination on unloading; a lost shipment does not create
stock. Return freight is bounded. An offer may become invalid if stock or
player cargo changes before acceptance. At most five live barter offers.
No daily transaction cap.

Travel fuel is distance-based; a dust storm doubles time, not distance.
Supplies are consumed automatically every four game days when available;
acquiring them while overdue consumes one immediately. A prolonged shortage
ends the run. Guards cost goods and protect cargo from an ambush.

Normal circuit requests ask for 3–6 units; payment is backed by city stock
and reserved when accepted. Both factions and civic institutions can issue
requests. Faction deliveries change local influence and personal reputation;
civic deliveries do not change the balance of influence.

Protection of particularly valuable loads incurs an additional scale-dependent
fee; small loads retain the original rate. See [BALANCE.md](BALANCE.md).

House Vareth requests tend toward Fuel Cells, Ammo and Components; The Union
tends toward Supplies, Textiles and Medpacks. These are preferences, not
exclusive goods or guaranteed requests. Real shortages, space and payment
stock still gate offers; civic requests are neutral.
