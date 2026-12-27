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


## Iteration 26 — a stronger test of blind circular trading

Player playtest: reached Day 66 by repeatedly visiting Rust Town, Metal Hill,
Bottle Cap Canyon and Dusty Oasis while trading cheaply bought goods for
expensive ones, carrying a varied inventory, ignoring route estimates and
the journal. This exposed a gap in the original benchmark: a random policy
is not a competent trader who deliberately ignores intelligence.

Two additional baseline policies use the same local legal-offer solver and
visited-market memory as the existing agents, but no reports, escort or
hazard penalty: **fixed-cycle** follows Rust Town → Metal Hill → Bottle Cap
Canyon → Dusty Oasis → Rust Town; **uninformed** chooses among adjacent
markets based on expected trading opportunities without reading reports.
They know usual town specialties and use local quotes, not hidden remote
stocks. Neither is a reconstruction of the player's precise actions/seed.

Paired first 100 seeds, 66 elapsed days, same horizon and policies. Old
control is the iteration-25 rules prior to the changes below; the new
engine uses the actual shared travel and escort rules including load cost.
Reproduce the new run with `node scripts/simulate-players.mjs 100 66 0 8`.

| Policy | Old survivors / 100 | New survivors / 100 | Old median elapsed days | New median elapsed days |
| --- | ---: | ---: | ---: | ---: |
| Cautious | 41 | 42 | 34.5 | 50 |
| Aggressive (uses reports) | 52 | 46 | 66 | 59 |
| Uninformed (adaptive route) | 26 | 10 | 28 | 21 |
| Fixed-cycle | 12 | 1 | 28 | 19.5 |
| Random | 0 | 0 | 9 | 9 |

Changes:
- Up to two concurrent active gangs, on different open unpatrolled roads.
  Daily chance 5.5% + 2.2 points × strongest eligible pressure, max 32%.
  Destination pressure weight is 0.25 + pressure^1.6; existing physical
  traffic decays. Ordinary road risks are unchanged.
- A raid adds half the remaining probability to 100%. Unguarded raid
  losses target 60–95% of departure cargo value; ordinary unguarded losses
  still target 30–60%. Guarded losses target 10–30% on a raid and 8–28%
  otherwise. Guarded encounter probability is still 40% of solo risk.
- Rangers follow 75% of ended raids, for 3–6 days, reducing their road's
  risk to 35% of ordinary. Escort fee reduced to ceil(0.2 × days + 1.2 ×
  baseline risk + 0.025 × unreserved cargo value); reserve road supplies
  first, no hidden hazard surcharge. Existing physical freight also faces
  the revised danger and benefits from patrols.
- The first 24 units of non-provision cargo require one Food or Water per
  travel day. Every additional block of up to 24 requires another per day.
  No hard cargo cap; food/water reserves are not commercial load. Waiting
  still costs one ration. The fee and travel preview use the identical
  departure calculation, including blocked trips. This adds a predictable
  operating expense to wealth accumulation rather than an arbitrary tax
  on repeatedly visiting particular towns.

This sample does not prove the optimal strategy or eliminate lucky runs.
The intended change is to make useful information and avoiding dangerous
corridors materially more valuable while retaining opportunities for trade.


Independent validation: seeds 100–199, same 66-day horizon; cautious 43/100,
aggressive 51/100, uninformed 9/100, fixed-cycle 0/100, random 0/100 survived.
The separate 80-world × 60-day connected economy run yielded 5,233 empty
stock slots / 230,400 (2.27%), 44,471 delivered units, and 7,556 lost units
(previous benchmark: 2.17%, 44,942, 7,130). The connected supply network is
still functioning; the revision has not simply disabled autonomous trade.

### Road encounter update (iteration 29)

The simulations above describe the earlier robbery rules. An unguarded
ambush now has a 50% chance of forcing a return to the departure city;
an escorted ambush causes no theft and no forced return. The existing
escort price, reduction in ambush probability, travel time and provisions
are unchanged. Washouts still prevent passage regardless of an escort.
The long-horizon survival benchmarks above have not been rerun for this
revision.

Starting settlements are randomized in iteration 30. Future strategy
benchmarks therefore include all eight towns; the fixed-cycle strategy
first takes a shortest route to its original loop. Earlier numerical
benchmarks used a fixed starting city.

### Routine patrol and road-risk update (iteration 32)

Road baseline risk rises from 10–19% to 12–21%. Daily raid chance starts
at 7.5% (up from 5.5%), with a 34% cap. Ranger patrols last 4–7 days,
max three active, and reduce risk by 65% on their roads as before.

Paired comparison of 40 seeded worlds over 35 days, with a stationary
listener at the random starting town: average active patrols rose from
0.33 to 2.18; unique patrol starts received locally from 27 to 163 in total.
Worlds with a patrol report in the first week rose from 1/40 to 40/40
(the new initial patrol guarantees a day-one report). Average actual
road risk across roads and days rose from 16.01% to 16.51%; empty market
stock slots changed from 2.22% to 2.14%, freight units delivered from
12,561 to 12,588, freight units lost from 2,134 to 2,254.

A smaller paired 40-day strategy benchmark (24 seeds per strategy) gave
survivors before → after: cautious 13→15, aggressive 14→15, uninformed
5→3, fixed-cycle 5→4, random 0→0. This is a directional check, not a
long-run balance guarantee; playtesting remains necessary.
