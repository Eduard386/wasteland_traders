# Roadmap

One tabletop, one economic simulation. Prioritize meaningful decisions under
uncertainty rather than additional screens or cosmetic complexity.

## Next, in order

1. **P0 — Validate the faction campaign in real play.** Check whether contracts
   create meaningful choices between survival, access, profit and support for
   either side. Calibrate political consequences and campaign duration. The
   seeded no-player war simulations are implemented (see BALANCE.md); player
   intervention and human timing still need validation.
2. **P0 — Browser regression coverage.** Automate card exchange, contract
   acceptance and delivery, hostile gates, road-note menu add/erase, travel,
   reload at encounter, campaign result/new game, and narrow tabletop layouts.
3. **P1 — Revalidate cautious versus aggressive trading.** Repeat the paired
   intelligence and survival experiments on the twelve-town campaign, rather
   than reusing results from the earlier endless eight-town world.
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
Two independently supplied factions, alternating frontier attacks and
recapture, physical delivery contracts, automatic faction relations and a
finite conquest outcome.
Current state/market/information/UI separation and rule tests are documented
in DEVELOPMENT.md. Keep documentation aligned with behavior as it changes.
