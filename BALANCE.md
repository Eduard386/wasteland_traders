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
escorts; fixed-cycle repeats Vardesh → Drelan → Velnor → Nerath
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

## Campaign strategy balance — 2026-12-29

Same 40 seeds (6000–6039), 10 policies, before and after: 800 runs.
120 elapsed days is an observation horizon, **not a game deadline**.
A win is a finished war with a neutral or trusted victor. Unresolved games
are neither wins nor losses. The prior rules are commit `28789c5`.

```sh
node scripts/simulate-campaign.mjs 40 120 6000
```

| Policy | Old wins / 40 | New wins / 40 | New unresolved | New losses |
|---|---:|---:|---:|---:|
| Cautious, notebook and escorts | 21 | 19 | 5 | 16 |
| Aggressive | 11 | 8 | 0 | 32 |
| Cautious, no notebook | 15 | 11 | 1 | 28 |
| Contracts only (procurement/provisions allowed) | 0 | 0 | 0 | 40 |
| Opportunistic hybrid | 23 | 19 | 4 | 17 |
| Cautious, ignore caravan sightings | 26 | 21 | 3 | 16 |
| Cautious, no escorts | 8 | 4 | 0 | 36 |
| Cautious, no extra reserve target | 36 | 25 | 3 | 12 |
| Cautious, no danger-aware detour scoring | 24 | 15 | 2 | 23 |
| Cautious, no added diversification penalty | 23 | 19 | 7 | 14 |

The contract-only policy never won even before the change; it is a heuristic
and does not reproduce a human's reported exploit. Its 159 old completed
deliveries yielded +594 units before expenses; its 91 new completed deliveries
yielded −14 units. The hybrid takes only local offers on the independently
chosen barter route when carrying enough goods; it completed 289 old (+1018
units) vs 120 new (+44 units) deliveries. New hybrid ordinary profit-seeking
barter stops without a contract in transit: 1691 / 1902 departures (88.9%).
These are not measured wall-clock percentages or prices; actual return depends
on the goods, local scarcity, provisions and other expenses. No action quota
is imposed.

The contract-only policy first reached hostility (when observed) at median
day 17 with 7 rival towns before, vs day 7 with 6 after. For the hybrid the
median first-hostility day in affected faction cases is 47 with 6 towns;
players who regularly support one side are hostile earlier, independently of
conquest. A rule test verifies four ordinary deliveries create hostility with
all six rival settlements still controlled.

Paired cautious vs aggressive: 12 only cautious wins, 1 only aggressive;
vs no notebook: 14 vs 6; vs no escorts: 16 vs 1; vs no detours: 10 vs 6.
Caravan-information alone did not show an improvement: 8 vs 10 discordant
wins (47.5% vs 52.5%). Do not interpret the small cohort as a precise causal
estimate; no extra reserve target outperformed the fixed two-unit reserve,
and the additional diversification penalty had no observed win benefit.
Further human tests and independent seeds are needed; do not reward a policy
with an artificial bonus or force a trade ratio to match the target.

The policies use actual rule functions and dated observations, not live remote
market or hazard state. They receive the complete daily notebook immediately
and do not model reading time, individual human skill, or every possible
contract-purchase strategy. The contract agent pursues one order at once,
although the game allows two. Earlier simulations on the eight-town world
remain historical only.

### Freight information diagnostic

```sh
node scripts/simulate-freight-intel.mjs 40 80 8000
```

40 no-player worlds through day 80 or conquest, same seeds before/after.
The direct tier-change estimate holds daily flows fixed and subtracts the
actual delivered units from the final stock; it is not a simulated alternative
history or a guarantee of profit.

| Metric | Old | New |
|---|---:|---:|
| Final legs observed | 7,716 / 14,142 (54.6%) | 11,107 / 13,127 (84.6%) |
| Observed legs unloading on expected day (excluding end-censored legs) | 6,567 / 7,590 (86.5%) | 9,489 / 10,925 (86.9%) |
| Mean units unloaded per delivery | 2.65 | 2.92 |
| Market-day/good batches with a lower tier due to unloading | 2,965 / 12,925 (22.9%) | 3,413 / 11,947 (28.6%) |
| Batches relieved from shortage | 2,741 (21.2%) | 3,156 (26.4%) |

The old sightings on intermediate legs are excluded from the first metric.
Final leg reports now point at the intended unloading market, not a transit
junction. The player still gets no exact quantity or guaranteed arrival.


### Asymmetric faction economy: first pass

```sh
node scripts/simulate-war.mjs 64 120 10000
node scripts/simulate-war.mjs 64 120 12000
node scripts/simulate-campaign.mjs 24 120 11000 cautious,aggressive,hybrid,contract-only
```

On the final coefficients, the 64 no-player worlds produced 31 Northern
victories, 23 Southern victories and 10 unresolved wars by day 120, with a
median finished day of 60, 18 captures and 10 recaptures (medians across
worlds for the last two). A separate 64-world cohort produced 29 Northern
victories, 25 Southern victories and 10 unresolved; median finished day 64.
Combined: 60 Northern, 48 Southern, 20 unresolved. Neither side is
dominant in this sample; exact symmetry is not assumed. The initial stronger logistics differences
caused a survival regression, so they were moderated: both sides keep the
same eight-day export reserve, with smaller but real differences in
dispatch priority, route and escort risk, and physical overhead.

Paired player diagnostic: same 24 seeds per policy, before vs initial pass
vs moderated policy (96 simulated parties in each configuration):

| Policy | Before wins | Initial wins | Final wins | Final bankruptcies | Final median day |
|---|---:|---:|---:|---:|---:|
| Cautious | 10 | 5 | 9 | 11 | 53.5 |
| Aggressive | 3 | 2 | 4 | 20 | 19.5 |
| Hybrid | 10 | 5 | 7 | 12 | 55.5 |
| Contract-only | 0 | 0 | 0 | 24 | 9 |

Final hybrid ordinary profit-seeking stops: 952 / 1,117 departures (85.2%),
104 completed deliveries. Contract-only completed 48 deliveries for only
+4 net units before travel costs. This small, reused tuning cohort is a
regression diagnostic, not a validated win-rate estimate. It shows no
contract-only wins and caution still beats aggression, but hybrid wins
remain below the baseline. Use independent seeds and human sessions to
validate faction parity and survival; earlier larger benchmarks refer to
previous rules.

### Opening and personal legacy pass

Same 24 seeds per strategy (11000–11023), new live opening crisis and cargo,
120-day horizon; the provenance and keepsake counters do not change economy:

| Policy | Wins | Bankrupt | Unresolved | Median day |
|---|---:|---:|---:|---:|
| Cautious | 6 | 14 | 4 | 33 |
| Aggressive | 1 | 23 | 0 | 15 |
| Hybrid | 8 | 14 | 2 | 35 |
| Contract-only | 0 | 24 | 0 | 9 |

Hybrid: 737 ordinary profit stops / 849 total trips (86.8%), 52 fulfilled
contracts. Contracts alone remain insufficient. Cautious survival is below
the previous nine wins, so tune and validate with independent cohorts rather
than declaring balance complete. No-player war on 64 separate seeds
(13000–13063): north 27 wins, south 34, three unresolved; median finish day
58, 18 captures and 10 recaptures. Opening validation: across 128 seeds all
had a funded reachable opening offer and initial medicine. A diagnostic
teleport directly to the destination after the actual route-day simulation
(without road robbery/food cost; not a real play strategy) delivered the
order legally in all 128. The clinic earned player gratitude within seven
days in 39 worlds (37 on the next day); five outbreaks ended before delivery.
No outcome is guaranteed. A verified effective treatment day now suffices
for clinical gratitude, without claiming that the epidemic was cured.

### Hometown opening (schema v14)

Same paired cohort, 24 seeds each (11000–11023), 120-day horizon:

| Policy | Wins | Bankrupt | Unresolved | Enemy victory | Median day |
|---|---:|---:|---:|---:|---:|
| Cautious | 12 | 11 | 1 | 0 | 48 |
| Aggressive | 3 | 21 | 0 | 0 | 28.5 |
| Hybrid | 8 | 14 | 0 | 2 | 45 |
| Contract-only | 0 | 24 | 0 | 0 | 9 |

Hybrid made 853 ordinary profit stops / 1008 trips (84.6%) and 92
deliveries. No-player war, 64 independent seeds (13000–13063): 29 north,
29 south, six unresolved, median finish day 68; median 20 conquests,
13 recaptures. Automated opening verification over 512 seeds found a
reachable, funded hometown request and an alternate opening market
quote greater in item count than the best local barter basket plus the
scheduled trip's daily provisions. Prices after travel and cargo losses
remain uncertain. Matched help/ignore trials in 128 hometowns had lower
epidemic severity the next day and verified clinical aid in all 128
helped cases. Both cohorts are deterministic regression checks, not
human first-minute engagement measurements.

## Paid roads: initial controlled freight experiment

Run `node --test tests/roadServices.test.mjs`. Each of 160 matched seeds
(1–160) starts with a six-pack escorted medicine convoy departing Vardesh for
Drelan, a medicine-empty receiving warehouse, and no other hazards or
dispatch orders. The actual freight step resolves after the service step;
the ordinary road risk and the convoy ID are identical across the three arms.

| Arm | Medicine lost (960 total) |
| --- | ---: |
| No intervention | 34 |
| Paid disruption (124/160 initiated successfully) | 173 |
| Paid ranger patrol | 3 |

66 of 160 paid disruptions were exposed (including failed orders in the
denominator). The closure/repair case also verifies delayed delivery, a
temporarily higher medicine sell quote, and eventual delivery of the
physical remaining goods. This is a deliberately controlled mechanic test,
not a campaign survival or profit estimate: payment, player travel,
alternative routes, regular events and player information timing matter
in actual play. Evaluate profitable timing and lobbying pressure in
subsequent full campaigns; do not guarantee successful manipulation.

## Fuel and automatic survival (schema v24)

2026-12-31, first balance pass. The old random combined provision drain
has been replaced with distance-based fuel, independent water/food timers,
automatic consumption when due (including on barter/delivery receipt), and
a grace period before terminal thirst/hunger. See ECONOMY.md for exact rules.

### Paired player benchmark

`node scripts/simulate-players.mjs 30 66 1000 6`, identical seed range 1000–1029
and 66-day horizon on the previous and revised versions (150 parties per
version). Strategy heuristics were adapted to buy the newly required fuel
and both provisions. These are headless exact-market barter agents, not
simulated spoken-offer availability or measured human play.

| Strategy | Old alive / 30 | Revised alive / 30 | Thirst deaths | Hunger deaths | Revised median final day (game tick) |
|---|---:|---:|---:|---:|---:|
| Cautious | 15 | 19 | 8 | 3 | 50.5 |
| Aggressive | 9 | 11 | 9 | 10 | 33.5 |
| Random | 0 | 0 | 25 | 5 | 14 |
| Fixed cycle | 1 | 0 | 17 | 13 | 20 |
| Uninformed | 1 | 1 | 7 | 22 | 19 |

The cautious survivors retained a median 49 physical goods, versus 34
previously. They hired escorts on 775/950 trips; aggressive agents on
152/699. In the separate stationary test (same 30 seeds), no trader
survived 66 days by waiting and purchasing only provisions from starting
cargo; median final tick was 26.5. Larger inventory is not itself victory.

### No-player warehouse / convoy simulation

`node scripts/simulate-economy.mjs 40 66` compares 2,640 world-days with
freight and the same period with isolated towns. Capacity is 24 per good.

| Good | Freight: empty stock days (%) | Freight: mean stock | Isolated: empty stock days (%) |
|---|---:|---:|---:|
| Water | 3.32 | 8.56 | 17.07 |
| Rations | 3.11 | 8.06 | 24.82 |
| Fuel Cells | 0.02 | 10.00 | 0.15 |
| Charge Packs | 0.17 | 11.62 | 8.15 |
| Components | 0.07 | 10.50 | 7.87 |
| Medpacks | 2.34 | 10.18 | 17.15 |

Across all goods, empty warehouse slots: 1.51% with freight vs 12.53%
without it. Freight delivered 37,801 cargo units in 11,316 launches; it
physically spent 14,833 fuel cells, 11,853 water, and 11,336 rations.
Scarcity and consequences remain local rather than universally locking
up the travel network. Since this sample is limited and actual bazaar
offers may be less favorable, follow-up playtesting is warranted.
