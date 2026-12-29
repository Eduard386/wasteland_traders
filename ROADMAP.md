# Roadmap

One tabletop, one economic simulation. Prioritize meaningful decisions under
uncertainty rather than additional screens or cosmetic complexity.

## Next: photorealistic tabletop pass (agreed order)

The goal is a single, credible top-down physical tabletop, not three adjacent
web panels. Keep the current atlas, notebook and barter mechanics; polish their
presentation without adding screens or changing the economy.

1. **P0 — Realistic notebook (implemented).** Photographic worn top-bound
   spiral notebook, approximately 15% wider, tilted along with the live
   writing and controls; up/down page navigation. Reprinted atlas reserves
   the matching blank area.
2. **P0 — Twelve settlement-specific table surfaces (implemented).** One
   photographic surface per city, independent of faction ownership; fades
   on committed arrival while illustrations, map and cards remain in place.
3. **P0 — Unified scale, lighting and composition (implemented).** Fit the
   square printed atlas uniformly in both axes; its notebook overlap, map
   interaction geometry and label anchors all follow the same physical sheet.
   Match notebook and goods-card aspect ratios to their source photographs,
   use shared upper-left illumination and contact/cast shadows, and keep the
   independent card flights at their original aspect ratios under the same
   lighting. Preserve the fixed desktop and stacked narrow layout. Review
   real-play readability and spacing at different viewport sizes.
4. **P1 — Photoreal handshake video (awaiting approved footage).** Retire all
   photographic-sprite/Canvas animations. Generate or capture a continuous,
   three-second overhead video with transparent background, natural approach,
   grip and release, and two distinct worn jacket colours (muted olive and brown).
   Verify both adult right hands each have exactly five anatomically consistent
   digits across the entire clip, including open/release frames. Confirm the
   clenched grip and sleeves do not morph, jump or disappear in mid-air.
   Calibrate the visible grip to approximately two unrotated goods-card widths,
   preserve the footage aspect ratio, keep the hands entering and leaving through
   opposite viewport edges, and test the result on desktop and narrow layouts.
   Use a real alpha video (WebM), no GIF or simulated stills; validate browser
   decoding and transparency on target browsers. The current confirmation uses
   the original trade click and gruff English “Deal!” audio with no visual or
   animation lock until approved footage exists. Trade rules remain unchanged.

5. **P1 — Daylight cycle (implemented).** Preserve the existing day-based economy.
   On committed intercity arrival (including a return), choose one of the other
   three time-of-day lighting scenes using an isolated seeded stream. Save the
   scene across reload; a full-day wait preserves it. Warm localized lamp light
   falls mostly on the atlas and notebook at night; keep cards readable. No
   simulated time passes while browsing.
6. **P1 — Tabletop animation and audible news (first pass implemented).**
   Independent card slides, drawn destination crosses/erasures, animated
   arrival annotation, subtle lighting, four rotating trader voices recorded in
   character-directed whole route utterances and emotionally varied event
   sentences with short mood-appropriate replies by a different speaker,
   a clearer radio arrival cue, civilian settlement life and frontier-only
   combat sounds (urgent calls, running soldiers, distant shots and rare blasts). Continue tuning the mix and reception cadence in real play.
7. **P1 — Multi-leg deliveries (implemented).** Contracts can reach towns
   within four travel days through accessible settlements, leaving two days
   of slack within the existing six-day deadline. At most three new offers per
   reception batch, favoring at least one multi-leg destination when available.
   Validate contract volume.

## Remaining gameplay and engineering roadmap (existing order)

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
