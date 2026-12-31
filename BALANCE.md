# Balance

Reproduce circuit measurements with `npm run simulate:circuit -- 30`.
Compare strategies on matching seeds with the same starting game and horizon.
Measure survival, travel, waits, trade and delivery activity, ambushes and
stock availability. Do not tune by giving the simulated agent access to hidden
world state or unlimited merchant stock. Historical campaigns and their
balance results are obsolete and remain accessible in Git history.

## Circuit observations (12 matched seeds, day 66)
Run: `npm run simulate:circuit -- 12 66`. Before the large-cargo escort
adjustment, 2/12 random, 1/12 speculator, 12/12 cautious and 12/12 informed
players survived. Average completed deliveries were 0, 0, 12.2 and 46.3;
average final physical cargo 2.7, 14.3, 48.5 and 151.6 respectively.
The passive market had 0.89% empty good/city/day observations. No player
strategy receives hidden market quotes for future towns.

## Escort adjustment (6 matched seeds, day 40)
Run before/after with `npm run simulate:circuit -- 6 40`. A modest extra
charge on cargo value above 20 internal units preserves the small-load
formula and makes protection of accumulated wealth less trivial.

| Strategy | Survival before/after | Mean cargo before/after | Mean deliveries before/after |
| --- | --- | --- | --- |
| Random | 1/6 → 1/6 | 4.2 → 4.2 | 0 → 0 |
| Speculator | 1/6 → 1/6 | 23.3 → 23.3 | 0 → 0 |
| Cautious | 6/6 → 6/6 | 48.2 → 46.3 | 7.8 → 8.2 |
| Informed | 6/6 → 6/6 | 95.3 → 65.8 | 25.8 → 26.0 |

Passive market unchanged at 0.73% empty observations. Small sample: not proof
of optimal balance, and not a human playtest. Retain the full-escort protection
rule, fuel consumption, delivery sizes and real stock constraints.

## Faction requests (6 matched seeds, day 40)
After the escort adjustment, the same seeds with differentiated faction
request weights gave random 1/6, speculator 1/6, cautious 6/6 and informed
6/6 surviving. Mean deliveries: cautious 7.2, informed 30.0. Mean final
cargo: cautious 46.3, informed 86.5. Passive market stayed at 0.73% empty.
This is a modest identity/decision change, not a faction-based price overlay.
The rise in informed cargo is worth watching with larger samples.
