# Roadmap

One tabletop, one economic simulation. Prioritize meaningful decisions under
uncertainty rather than additional screens or cosmetic complexity.

## Next, in order

1. **P0 — Validate survival balance in real play.** Compare cautious and
   profit-first routes and a repeated loop over a long game; evaluate recovery
   after loss, accessibility of provisions and cost of escorts. Seeded
   strategy checks and paired single-habit ablations are implemented (see
   BALANCE.md). Actual human play and dynamic reserve/escort policies remain
   to be tested.
2. **P0 — Browser regression coverage.** Automate card exchange, invalid
   offers, road-hover and note menu add/erase, two-way travel, interruption and
   reload at encounter, bankruptcy/new game, and narrow tabletop layouts.
3. **P1 — Meaningful long-term progression.** Decide on a finite trader expedition versus endless survival. The 15–20
   elapsed-day diagnostic in BALANCE.md suggests a playable initial target
   range; confirm actual 15–30 minute sessions. A purely passive survival
   deadline is insufficient. Test a tangible physical-goods objective
   rather than arbitrary score before implementing a win condition.
4. **P1 — Deepen existing causal relationships.** Validate freight outfit
   failure and replacement, persistent local shortages, cascade recovery and
   the player's influence as a resource supplier. Avoid adding event types
   merely to make the notebook busier.
5. **P2 — Information quality and atmosphere.** Improve useful but incomplete
   report wording and prioritize actionable changes over repetition. Delayed
   typed notes and playable road radio are implemented; validate real-time
   pacing and whether players actually wait for the news to arrive.

## Completed foundations

Deterministic day progression, physical stock and marginal quotes,
city-owned freight, equipment loss/replacement, shared road hazards,
resource-dependent world events and recovery, dated local news, handwritten
notebook, manual pencil map annotations, card barter, animated travel and central dialogs.
Current state/market/information/UI separation and rule tests are documented
in DEVELOPMENT.md. Keep documentation aligned with behavior as it changes.
