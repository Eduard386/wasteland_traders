# Balance

The intended advantage of prudence is resilience, not guaranteed wealth.
A profitable repeated trade loop should not be an indefinitely safe strategy.

## Twelve-town campaign (current)

```sh
node scripts/simulate-war.mjs 64 120 0
node scripts/simulate-war.mjs 64 120 1000
```

These baseline diagnostics predate the same-faction-only ranger patrol rule;
repeat them before treating the numbers as current. They let the war and NPC
economy run without player intervention. At 120 elapsed days:

| Seeds | Northern wins | Southern wins | Still contested | Median completed elapsed days | Median captures / recaptures |
|---|---:|---:|---:|---:|---:|
| 0–63 | 30 | 27 | 7 | 58 | 18 / 9 |
| 1000–1063 | 23 | 30 | 11 | 68 | 20 / 11 |

Neither side appears to dominate across these samples; this is not proof of
exact equality. Completion is not guaranteed by a deadline. Both effects of
deliberate player deliveries on campaign success and real-time session length
still need testing. Contracts and battles use actual goods, not a separate
strength currency.

## Historical eight-town survival baseline

The following results predate the faction campaign and are archived solely
as a reference for previous tuning; the new graph, terminal conditions and
logistics make them non-comparable. Re-run the strategy suite before using
these numbers as current balance evidence.

### Reproduce the strategy harness

```sh
node scripts/simulate-players.mjs 40 66 0 8
node scripts/simulate-players.mjs 100 66 1000 8
```

Arguments: number of seeds, elapsed-day horizon, seed offset, worker count.
Each strategy uses the same seed range and actual game rules. It has its own
trajectory; world and traffic diverge with decisions. The horizon is 66
elapsed days, not an ending or victory state. "Survived" means still
solvent and capable of advancing at that horizon.

The informed strategies read only reports retained as notebook notes,
current-town stock, known topology/specializations and previously observed
stocks. They estimate risk from a generic baseline and aged notebook reports,
not the precise hidden risk, destination inventories or world events.
Headless policies assume all relevant notes have arrived; they do not model
real-time notebook reveal delays or whether a human listens to radio tracks.
Cautious favors safety, a larger ration reserve and more frequent escorts;
aggressive favors opportunistic profit and selectively hires only for high
expected gain from protection. Both execute the same legal actions.
Uninformed uses local trading and remembered markets but no notebook or
escorts; fixed-cycle repeats Benton → Mill Creek → Fairview → Cottonwood
after reaching the loop; random makes bounded legal moves.

## Independent holdout (seeds 1000–1099, 500 parties)

| Strategy | Survived | Median elapsed days | Robbery goods lost (total) | Escort goods paid (total) |
|---|---:|---:|---:|---:|
| Cautious | 64/100 | 66 | 439 | 3159 |
| Aggressive | 17/100 | 24 | 2815 | 269 |
| Random | 0/100 | 9 | 324 | 110 |
| Fixed cycle | 0/100 | 12 | 2476 | 0 |
| Uninformed | 0/100 | 15 | 2304 | 0 |

The improvement is 47 percentage points on the holdout. In the earlier
40-seed tuning run, cautious survived 21/40 and aggressive 6/40.
The old benchmark's policies and rules differed; treat this as a comparison
of current policies, not a like-for-like estimate of a human player's odds.

The balance changes make ordinary solo theft more costly (50–80% of marked
cargo), active-gang theft more severe (75–100%), patrols more protective
(15% of baseline danger), and escort costs smaller and more predictable.
No numerical risk or prices are exposed in the UI. The cautious policy still
pays for many escorts and can fail; playtesting should check that protection
is a decision, not an automatic purchase. Uninformed and fixed-route policies
did very poorly at this horizon: verify the opening remains approachable.

## Other diagnostic scripts

```sh
node scripts/simulate-economy.mjs 50 60
node scripts/simulate-harvest.mjs 50 60
node scripts/simulate-market-rumors.mjs 50 60
node scripts/simulate-radio.mjs 50 60
```

These isolate economic behavior, constrained harvests, historical market
reports and radio availability, not human strategy performance.

## Paired habit ablation (new, independent of the strategy benchmark above)

Reproduce the two cohorts:

```sh
node scripts/simulate-habits.mjs 160 66 2000 8 core
node scripts/simulate-habits.mjs 120 66 4000 8 sensitivity
```

There are 1,440 core trading parties (9 arms × 160 seeds) and 1,800
sensitivity trading parties (15 arms × 120 seeds), 3,240 trading parties
in total. Each common arm uses the same 280 distinct seeds. The script also
runs a stationary control that buys only required provisions and waits.
No gameplay rules are modified. All branches use the same trader, local
market planner, seed, legal gameplay transactions, memory and generic risk
prior; only the declared policy setting changes.

Full policy: notebook market and road information, selective escort hiring,
two extra provision units targeted, risk/closure-aware route scoring, and
a concentration penalty over four commercial types (goods other than food
and water). Reading disabled means neither marketplace reports nor road
reports influence decisions; the player still has the same ability to obtain
an escort quote and hire guards. All choices preserve the rations required
for actual travel. A zero extra reserve target does **not** force the cargo
to contain zero spare provisions. The market planner may acquire more as
trade goods. The zero diversification penalty also does **not** force
concentration: diminishing trade returns naturally diversify cargo.

### Combined common arms (280 seeds each, 66 elapsed days)

| Arm | Survived | Rate | Difference from full |
|---|---:|---:|---:|
| Full | 158 | 56.4% | — |
| No notebook | 101 | 36.1% | −20.4 pp |
| No guards | 24 | 8.6% | −47.9 pp |
| No extra reserve target | 203 | 72.5% | +16.1 pp |
| No danger-aware route scoring | 143 | 51.1% | −5.4 pp |
| No extra diversification penalty | 191 | 68.2% | +11.8 pp |
| No notebook or guards | 1 | 0.4% | −56.1 pp |
| Market news only | 123 | 43.9% | −12.5 pp |
| Road news only | 120 | 42.9% | −13.6 pp |

Paired effect (with minus without) and approximate 95% intervals computed
from the within-seed differences; exploratory, not multiple-comparison
adjusted:

| Habit | Effect | Approximate interval (pp) | Only with / only without survived |
|---|---:|---:|---:|
| Read notebook, escorts available | +20.4 pp | +13.2 to +27.6 | 87 / 30 |
| Read notebook, no escorts | +8.2 pp | +4.8 to +11.6 | 24 / 1 |
| Hire escorts, notebook available | +47.9 pp | +41.6 to +54.1 | 139 / 5 |
| Hire escorts, no notebook | +35.7 pp | +30.0 to +41.4 | 101 / 1 |
| Extra two-unit provision target | −16.1 pp | −22.8 to −9.4 | 27 / 72 |
| Danger/closure-aware route scoring | +5.4 pp | −0.2 to +10.9 | 39 / 24 |
| Extra diversification penalty | −11.8 pp | −18.8 to −4.8 | 35 / 68 |
| Market news, given road news | +13.6 pp | +6.5 to +20.7 | 73 / 35 |
| Road news, given market news | +12.5 pp | +6.3 to +18.7 | 59 / 24 |

Effects are conditional on the full policy, not additive. The paired
seed aligns initial conditions, not later physical world states: decisions
change stock and traffic. The trader is a deterministic heuristic with
approximate prices and known production rules, not a human player.

### Sensitivity — separate 120 seeds

| Intervention (all others unchanged) | Survived | Rate |
|---|---:|---:|
| Full (2 extra provisions, diversity weight .75) | 68 | 56.7% |
| 0 extra provisions | 86 | 71.7% |
| 1 extra provision | 82 | 68.3% |
| 4 extra provisions | 26 | 21.7% |
| No added diversity penalty | 86 | 71.7% |
| Light penalty .25 | 71 | 59.2% |
| Strong penalty 1.5 | 56 | 46.7% |
| Strictly avoid recent raid/washout reports if viable alternative exists | 67 | 55.8% |
| No escorts, danger-aware routing | 9 | 7.5% |
| No escorts and no danger-aware routing | 0 | 0% |

Interpretation:
- Reading has economic and routing value. Across both cohorts the reader
  buys escorts on 74.4% of trips vs 92.3% without reading; known patrols
  save fees. Actual failed crossings: 0.23 vs 3.38 per 100 trips. More
  protection does not automatically mean greater resilience.
- Escorts are disproportionately powerful. The current protection promise
  (no stolen goods on guarded trips) stands; a richer escort decision needs
  separate balancing, not a silent change to the rule.
- Road-aware scoring prevents many failed crossings, but its incremental
  survival effect with escorts is uncertain. Strict avoidance reduced
  actual raid-road trips from 10.49 to 0.16 per 100 in the second cohort
  with essentially unchanged survival. Without guards, danger-aware
  routing mattered much more (9 vs 0 survivors).
- The reserve experiment compares targeted purchases, not absence of
  food/water. The first cohort's average extra provisions *before* escort
  payment were 5.96 vs 5.09 with no extra target. A mandatory buffer can
  cost trading capital and may be stolen; no conclusion that reserves are
  worthless. A dynamic buffer based on local conditions is worth testing.
- Natural diversification already occurs without a penalty. In the first
  cohort, four commercial types averaged 3.56 vs 3.31 at departure;
  concentration (Herfindahl sum of squared quantity shares; smaller means
  more even) fell from .423 to .364. Robbery losses fell from 10.44 to
  8.61 goods/100 trips but overall survival fell. The additional penalty
  can sacrifice better barter opportunities. Avoid introducing mandatory
  diversification or bonuses based on this experiment.

### Session length diagnostic (core, 160 seeds)

Milestones count solvent players at the first decision point on or after
the named day (the final 66-day horizon is exact). Median actions among
those who reached that milestone:

| Elapsed days | Full solvent | No notebook solvent | Stationary solvent | Median trips, full | Median barters, full |
|---|---:|---:|---:|---:|---:|
| 10 | 155 | 149 | 106 | 8 | 18 |
| 15 | 139 | 124 | 22 | 12 | 27 |
| 20 | 122 | 102 | 0 | 16 | 35 |
| 30 | 103 | 79 | 0 | 24 | 52 |
| 45 | 92 | 70 | 0 | 35 | 76 |
| 66 | 90 | 63 | 0 | 50 | 111 |

A simple stay-put policy already survives 15 days in 22 of 160 starts
without earning trade profit or leaving town; it never survives 20 days in
this sample. This is a lower-bound exploit check, not a proof that optimized
local arbitrage cannot survive longer. A deadline alone is not a satisfying
positive goal. A 15–20 elapsed-day expedition is a plausible candidate for
15–30 real minutes, but no wall-clock playtime was measured. Test with humans
before fixing a deadline or goal. Keep the endless mode/rules unchanged
until the goal design is agreed.
