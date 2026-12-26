# Balance benchmark — iteration 24 (2026-12-26)

## Reproduce

Node 24 (deterministic seeds); no UI or server.
`node scripts/simulate-players.mjs 1000 60 0 8`
runs 1,000 seeds (0–999) for each of three strategies, 3,000 individual
parties. Set the last argument to the desired worker count.
`node scripts/simulate-economy.mjs 80 60`
runs 80 connected and 80 isolated worlds without a player.

Headless agents call the same pure game rules as the live application:
initial inventory, legal marginal-price barter, rest, escort quote,
journey, radio reception, bankruptcy. They have access to local quotes,
past visited market memory, known usual specialization/import categories,
and dated received reports, not actual remote stock, live threats or
future random events. Thus this is a comparison of three baseline agents,
not optimal human play or a proof of the game's difficulty for every player.

- Cautious: bounded one-stop lookahead, two-day reserve beyond road
  length when affordable, greater risk penalty, more likely to buy escort.
- Aggressive: same lookahead, one-day reserve, fewer escorts and lighter
  hazard penalty.
- Random: random reachable destination, simple food/water purchase,
  arbitrary legal commodity exchange and occasional escort.
- A survivor reaches 60 elapsed days and is not bankrupt. Goods is the
  simple count of units, not nominal local value or a mathematical net worth.
  Empty-stock rate for the player agents samples settlement inventories on
  trip completion, not every elapsed day; the autonomous economy benchmark
  separately samples every day.

## Result

| Policy | Survived / 1,000 | Bankrupt | Median elapsed days | Median final units, survivors | Ambushes / trips | Failed passages | Guarded trips |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Cautious | 436 | 564 | 42 | 45 | 3,715 / 29,134 | 96 | 7,295 |
| Aggressive | 561 | 439 | 60 | 39 | 4,516 / 31,035 | 113 | 1,780 |
| Random | 0 | 1,000 | 9.5 | — | 861 / 6,456 | 219 | 1,170 |

On the preceding parameters after implementing paid blocked journeys, the
same final policies on seeds 0–199 (600 parties) had zero survivors at day
60; median days 5 cautious, 6 aggressive, 4 random. That control restores
the iteration-23 graph risks, initial inventory (one water, one food,
two random lots of 1–3), guard fees, encounter severity, recurrence and
freight, keeping the new failed-journey and shared player rules. This is
a nested seed comparison, not equal-size cohorts or a claim that tuning
alone proves an optimal strategy.

Changes following the failed initial runs:
- Starting inventory: 3 food + 3 water + two seeded cargo lots of 4–6 units.
  Existing players retain their inventories.
- Ordinary route risk: 10–19% rather than 18–35%, depending on route;
  active raids still increase risk as before; rangers and guards
  reduce it. Normal unguarded loss targets 30–60% of cargo value;
  active raids 45–85%; guarded losses 10–30% or 20–40% respectively.
- Guard fee in barter value: ceil(0.25 × days + 1.5 × baseline risk +
  0.035 × unreserved cargo value), with integer goods rounding and trip
  rations protected.
- Reduced exogenous recurrence rates for drought/washout/failure/fire;
  raider frequency responds to observed physical traffic; new freight
  costs and stale orders create scarcity and opportunity.

The strategic policies decisively outperform uninformed movement, but the
cautious one pays more for escorts and survives less often than the
aggressive policy. Its survivors hold more cargo at the median; it suffered
a 12.8% ambush-per-trip rate versus 14.6%, and lost fewer units per trip
(1.04 versus 1.35). Caution is not guaranteed optimal, and the game is
still hard. Further testing with actual human decisions is warranted.

## Autonomous economy (80 worlds × 60 days)

| Metric | Old parameters | New parameters |
| --- | ---: | ---: |
| Empty stock slots / 230,400 | 4,051 (1.76%) | 4,992 (2.17%) |
| Units delivered | 43,451 | 44,942 |
| Cargo units lost | 10,267 | 7,130 |
| Blocked caravan-days | 1,026 | 716 |
| Convoys per connected world-day | — | 7.53 (maximum 8, absent legacy multi-convoy saves) |
| Actual logistics/escort goods spent | 0 | 31,657 |
| Replacement scrap consumed | 0 | 3,154 |
| Cart replacements | — | 1,577 |
| Outfit-days disabled by loss of cart | — | 318 |
| Outfits still without replacement at final day | — | 8 |

The connected new worlds had 2.17% empty stock slots versus 16.71%
in the no-road stress comparison. This supports freight's continuing
economic role, with more opportunities created by actual expenses and
scarcity rather than arbitrary pricing. These are not player win rates.
No-road worlds deliberately represent an extreme control, not identical
causal event trajectories.
