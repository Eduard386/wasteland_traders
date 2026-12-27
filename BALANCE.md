# Balance

The intended advantage of prudence is resilience, not guaranteed wealth.
A profitable repeated trade loop should not be an indefinitely safe strategy.

## Reproduce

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
