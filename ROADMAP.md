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
   A photographic transparent wear layer adds dust, stains, worn edges and
   cup rings with settlement-dependent placement; tune perceived dirt in browser.
3. **P0 — Unified scale, lighting and composition (implemented).** Fit the
   square printed atlas uniformly in both axes; its notebook overlap, map
   interaction geometry and label anchors all follow the same physical sheet.
   Match notebook and goods-card aspect ratios to their source photographs,
   use shared upper-left illumination and contact/cast shadows, and keep the
   independent card flights at their original aspect ratios under the same
   lighting. Preserve the fixed desktop and stacked narrow layout. Review
   real-play readability and spacing at different viewport sizes.
4. **P1 — Photoreal handshake video (implemented; browser review pending).**
   Replaced stills, sprites and Canvas with the trader footage supplied by the
   player. Reversed the natural withdrawal to create the approach, retained
   the real clasp and forward release, removed the blue backdrop and all source
   audio, and edited to a three-second VP9 alpha WebM. Different worn olive and
   brown jackets, two hands, transparent first/last frames. Uniform physical
   calibration follows the unrotated goods-card width (3–3.7 card widths).
   Frame-verified safe rows keep cropped elbows outside the screen throughout
   approach, clasp and release. Skip the visual where the safe band cannot fill
   the viewport within that scale or reduced motion is requested. Existing
   trade click and English “Deal!” are retained. The 360×640 source has been
   locally restored with 4× Real-ESRGAN (weak-denoise dominant), stabilized
   detail across adjacent frames, and smoothed alpha edges. New detail is
   estimated rather than recovered from a higher-resolution source. Frame review verified two arms and a consistent clasp;
   occluded fingers cannot be individually counted in every pose. Browser
   decoding/transparency and visual scale still merit live review.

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

## Proposed — From a tabletop trading game to an inhabited frontier (discussion)

New direction: make the player feel like a real merchant listening, judging and
negotiating in an unfamiliar living world. Retain the actual resource economy,
finite stocks, freight, contracts, shortages, risks, faction consequences and
causal simulation. The bazaar experiment is implemented alongside the existing barter interface;
replacing it permanently remains subject to testing. The setting and video
proposals are not approved replacements of the current presentation.

1. **P0 — Audible, offer-driven bazaar (implemented, balance iteration).**
   Notes is selected by default; Trade is a second page on the same
   notebook. All six cargo icons are always visible. Each icon can request
   a desired good, using a separate English player voice ("Looking for ...");
   the request increases the likelihood of a feasible matching bid without
   changing stock or rates. It can be cleared or replaced. The old panel
   remains in code for comparison/debugging via `?manual=1` only.
   - Real stock-backed mixed payment and receipt baskets, all affordable
     goods eligible, including fragmented cargo. Six stable local merchants
     differ in voice, generosity, favored goods, lot sizes and patience.
     Each may make two or three distinct offers per city/day, 14 total;
     five active/announcing at once. Decline, Deal and expired terms stay
     crossed out; a specific bid is never repeated on the same day.
   - Spoken rates are firm; a change in either side's stock or available
     cargo invalidates affected bids, not still-fulfillable ones. All trades
     use the same atomic physical transfer including actual civic aid.
     A completed Deal plays the existing handshake and voice.
   - Trade pauses Notes and local scripted speech, keeping ambient sounds.
     Player inquiries pause merchant announcements. Exact one-piece merchant
     recordings cover single and common compound exchanges; rarer exact bids use a recorded introduction from that same merchant
     with exact terms written in the notebook. No browser voice synthesis or
     phoneme/word splicing. Each accepted bid plays its own merchant's
     recorded Deal. Keep
     adding high-frequency compound and larger bids based on play data.
   - **Next:** evaluate survival, strategic requests, finite demand, actual
     trade vs delivery share and desire to wait for better bids across
     matched seeds and human sessions. Tune patience, bargaining margin and
     scarcity without hiding affordable goods or incentivizing rerolls.

2. **P0 — Original setting: the Serev Basin (pilot implemented).** The
   approved direction and phased plan live in [WORLD_DESIGN.md](WORLD_DESIGN.md).
   Vardesh is a sandstone spaceport and Sarnuk a working water settlement,
   with local ambience, surface materials, dialogue and observations. The
   Hollow Tide changes actual production for two days each cycle. Test
   `?pilot=1` to start in one of the two using a separate save. Keep all twelve
   settlements and the full economy intact for comparison.
   Four development references exist; all twelve towns now have local
   material profiles, customs, first-hand notes and resident roles. The map
   is a dry Serev Basin freight survey. Local desert-clan customs, House Vareth's consolidation of power through outside agreements and The Union's defense of local traditions, ordinary droids and spacecraft, and subtle
   mysteries replace forced ancient/industrial juxtapositions. Tone is austere and disquieting,
   not cheerful space fantasy; see WORLD_DESIGN.md. The Hollow Tide now
   also suspends new bulk parts/water loads for two days, with bounded
   dispatch notices in the notebook. Matched 100-seed three-mode audit
   measures deliveries and importer scarcity. Next: human playtest, replace
   remaining cheerful voice takes (incompatible clips disabled; 15 new House Vareth / The Union phrases and all 24 capture sentences are bundled), validate pronunciation and emotional performance in human playtest and record distinctive field beds (twelve runtime
   mixes and eight new tabletop materials are implemented), then evaluate a second
   phenomenon with actual route/logistics consequences. Preserve original
   human motives and the shared economy.

3. **P1 — Brief windows into the world.** Test small, art-directed inset
   video frames while the existing marker travels on the atlas; later
   consider cargo loading/unloading, short animated conversations and
   encounter/recovery scenes. Reflect the real event, direction, terrain,
   local culture and committed outcome, never invent a contradictory battle,
   cargo loss or arrival. Begin with a few reusable short travel clips,
   synchronized with travel progression, with a skip/reduced-motion option;
   don't create an extra full-screen transition or make repeat journeys
   significantly slower. Maintain the functional desk outside the inset and
   use a static fallback if footage cannot load. Use original coherent
   footage and sound, preferably supplied or generated without mandatory
   paid credits. Defer large-scale asset generation until the original
   setting and camera are agreed; measure whether clips improve immersion
   without destroying the rhythm of a short campaign.

## Proposed — Living tabletop and a less static camera (discuss before implementation)

Make the surroundings feel inhabited rather than adding decorative motion for
its own sake. The atlas, notebook, handwritten marks and barter remain the
primary interactive objects.

1. **P1 — Ambient physical reactions at the existing overhead angle.**
   Prototype a few subtle, context-sensitive effects with realistic scale,
   lighting, contact shadows and synchronized sound:
   - In frontline towns, synchronize an occasional small fall of loose dust
     or dirt onto the table with a nearby explosion from the existing audio
     soundscape. Distant blasts need not produce debris. No intrusive camera
     shake or obstruction of the journal or cards.
   - Occasional audible gusts lift and flutter a loose atlas corner or notebook
     page edge, without moving text, controls or hit targets out of alignment.
   - A fly can enter, buzz, land briefly on an unused desk area, then take
     off; an occasional small beetle crawls along the edge of the table.
     Keep these infrequent, scaled believably and not constant loops.
   - Consider soft passing shadows, drifting dust in lamplight, a slight
     paper-edge movement, or changes in reflected light. Tie the selection
     to the locality, time of day and existing ambient audio where possible.
   Use a shared audiovisual event scheduler so movement and sound agree;
   let the scene remain quiet, avoid masking spoken clues, respect reduced
   motion and sound settings, and keep decorations non-interactive. Real
   play must remain responsive and readable with a bounded animation budget.
   These are proposed atmospheric effects, not additional economic events.

2. **P2 — Evaluate a shallow oblique camera and a visible outside world.**
   Do not commit to a full visual redesign yet. Prototype the existing
   90-degree overhead view against a camera at approximately 75 degrees
   to the tabletop (15 degrees off vertical), with 65–80 degrees as a
   comparison range. Test a slightly wider composition or visible far table
   edge, with a narrow background strip: an out-of-focus passer-by, soldier,
   passing truck or other city-specific motion. A tilt by itself will not
   reveal the surroundings if the tabletop still fills the entire frame.
   Also compare a cheaper overhead alternative using passing shadows and
   sounds alone. Assess whether extra depth and world presence justify lost
   map area and additional visual work.
   If the angled prototype is clearly better, project the entire physical
   tabletop consistently (paper, printed roads, dynamic labels and pencil
   marks, goods, keepsakes, shadows and hit targets). Recalibrate handshake
   footage, desk textures, object depth, occlusion, popup positions and
   responsive sizing; some existing overhead photographs may need new
   perspective-matched assets. Preserve readable handwriting, accurate
   pointer/keyboard interaction and uninterrupted travel/barter animations.
   Keep the existing overhead scene as the fallback until approved in
   real play. Decide on the final camera before regenerating assets at scale.

## Remaining gameplay and engineering roadmap (existing order)

1. **P0 — Validate the faction campaign in real play.** Check whether contracts
   create meaningful choices between survival, access, profit and support for
   either side. Calibrate political consequences and campaign duration. The
   seeded no-player war simulations are implemented (see BALANCE.md); player
   intervention and human timing still need validation. The first asymmetric
   faction economy and contextual soundscape pass is implemented: House Vareth
   centralized freight/requisition versus The Union local relief, distinct
   payout/risk policies, four voices, 48 complete phrases and ownership
   ambience. Validate whether the contrast is perceptible without new UI,
   whether occupation conversations sound natural, and whether neither
   faction gains a dominant mechanical advantage.
2. **P0 — Browser regression coverage.** Automate card exchange, contract
   acceptance and delivery, hostile gates, road-note menu add/erase, travel,
   reload at encounter, campaign result/new game, and narrow tabletop layouts.
3. **P1 — Revalidate cautious versus aggressive trading (first campaign
   benchmark complete).** Same-seed before/after policies now include
   contract-only and opportunistic deliveries; see BALANCE.md. Validate with
   larger independent cohorts and human sessions, especially reserve sizing
   and cargo-specific intelligence.
4. **P1 — Deepen existing causal relationships.** Validate freight outfit
   failure and replacement, persistent local shortages, cascade recovery and
   the player's influence as a resource supplier. Freight capacity is now six
   and sightings describe the final delivery leg; cargo can be annotated
   manually. Verify whether useful freight intelligence improves decisions,
   not just the number of reports. Avoid adding event types merely to make the
   notebook busier.
   - **Implemented, first balance pass:** funded road services and interference.
     Local offers to fund a patrol (same-faction roads only), pay
     a named bandit gang for risky disruption. Regional dust storms replace road closure and repair jobs.
     Use actual goods, delayed and uncertain outcomes, limited concurrent
     commitments, faction consequences and existing physical hazard/freight
     systems. No free loot or guaranteed profitable manipulation. Keep map marks
     purely informational. Click a road → Road services → select → confirm.
     Patrols are local; disruption may reach one
     additional settlement. Revisit prices, effectiveness and political risk
     in human sessions; test the value of a current caravan sighting.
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

## Player stakes and lasting memories (agreed order)

1. **P0 — A reason to care in the first minute (implemented; playtest pending).** Start
   in one of twelve random hometowns, marked permanently in pencil on the atlas.
   Mae (clinic helper) and Len (old neighbor) address the player directly with
   distinct voices. A real home outbreak and low local reserves compete with
   an attractive neighboring export market. The starting cargo contains exactly
   five medicine packs and one randomized non-medicine cargo batch: either
   the four-pack clinic request or a five-pack delivery elsewhere is affordable,
   but completing both requires additional trade. The optional four-pack medicine
   request, funded payment and market rumor are already written; the player
   may help by contract or ordinary barter, trade elsewhere, or keep the
   cargo. No mandatory mission or political reward/penalty for civilian aid.
   The opening clinic letter is issued immediately when the home delivery is completed; actual treatment and supplies determine later gratitude. Capture reports
   prompt a personal reflection; resident displacement/return depends on
   real jurisdiction and visits. The ending states the fate of home.
   **Next opening improvement — filmed briefing (asset needed, not implemented).**
   Replace the introductory modal with a skippable 20–30 second, grounded
   photorealistic English briefing, presented before the tabletop. One or
   more recurring local speakers (men and women), varied believable clinics,
   workshops and streets matching the starting town. Address the player
   directly, explain the war without picking a morally correct faction,
   and ask for four medicine packs for the actual hometown clinic. Acknowledge
   that trading the same medicine elsewhere could pay much more. Show how
   to listen, note useful news in the notebook, mark the atlas, buy where
   goods are plentiful and sell where they are scarce, and save food/water
   for travel. Suggested dialogue: “You know this town. It's home. House Vareth
   is pushing to bring the councils under its authority. Our clinic needs four
   packs of medicine. I can't pay much. You could get more down the road.
   Your call. Listen to the traders, write down what matters, mark your
   roads. Buy where there's plenty, sell where there's need. Keep something
   to eat and drink. Come back in one piece.”
   Generate up to twelve distinct city scenes only when footage is available
   without new paid credits; begin with a few complete, coherent takes.
   Avoid speaking dynamic city/faction names through spliced syllables;
   retain the real state-specific opening request and nearby market note.
   Provide captions, mute/skip and a static accessible fallback. Start the
   journal clock only after the briefing ends or is skipped. Avoid replaying
   the existing introductory voice dialogue when the video already speaks it.
   Never force the first delivery. Current briefing remains until footage
   can be tested and integrated.

2. **P0 — Visible consequences and physical recognition (implemented).** Observe actual
   player-supplied goods used by clinics, workshops, fire crews and food/water
   relief. The opening clinic letter thanks the completed delivery itself. Other keepsakes reward demonstrated contribution: effective clinic
   treatment, completed repair or extinguished fire, or sustained relief. Stock
   reversals, duplicated receipts and unsupported claims cannot earn it.
   Issuer, settlement, faction at recognition, and date follow the object.
   The six distinct reward artworks are larger photographic physical objects:
   two ribbon service medals, a relief medal, a stamped clinic letter, a
   workshop certificate tucked below the notebook, and an embroidered fire
   crew patch, placed at separate fixed locations rather than a HUD row.
   Assess physical sizing and collision-free placement during desktop play.
3. **P1 — Familiar residents (implemented; listening review pending).** Two fictional recurring residents per town,
   stable identities and voices, greeting, return, gratitude and concern
   based on remembered visits and real events. Occupation can displace one;
   do not invent deaths or imply a player saved a city without evidence.
4. **P1 — Neutrality dilemma (implemented).** Official faction decorations live on the
   desk alongside civic gratitude. Only the issuing faction can reclaim its own award in one of its towns,
   after loss of trust and substantial material support for its rival.
   Enemy checkpoints never confiscate decorations. Civic gifts are not military credentials.
   Enemy towns and roads are read-only on the atlas; no new route marks, road
   services, or delivery requests for hostile territory. Accepted orders that
   lose access are voided and their escrow released without an extra penalty.
   Local market rumors stay within current faction territory. An already
   occupied trader can still leave to an accessible town.
   Maintain existing faction access rules and honest warnings. Do not
   add an artificial morality score or turn keepsakes into barter currency.
5. **P1 — Personal end of campaign (implemented).** Tell the factual story of the trader:
   crisis assistance, trusted and hostile factions, deliveries, recognizable
   towns, rewards retained/lost and the fate of the final cargo. Also show
   the record when the player fails, rather than only a generic game over.

   **Next ending improvement — filmed epilogues (assets needed, not implemented).**
   Replace both terminal result modals with skippable, photorealistic English
   video epilogues, consistent with the opening briefing and recurring local
   residents. Produce at least one victory and one bankruptcy scene; vary
   the speaker, settlement backdrop and tone when more footage is available.
   - Victory: reflect that the war has ended, acknowledge the actual winning
     faction and the player's verified contribution, and show what became of
     the hometown. Keep the tone grounded rather than declaring either side
     morally good or crediting the trader with every victory.
   - Bankruptcy: a fitting final scene for a trader who can no longer continue,
     with consequences consistent with the real fate of home, reputation and
     possessions. Do not imply death or events unsupported by the simulation.
   - Both endings: combine complete natural video takes with a state-driven
     closing record (days survived, deliveries, proven civic aid, faction
     relations, retained/reclaimed awards, home and final cargo). Select
     footage by the actual outcome; never fabricate achievements or splice
     spoken names into dialogue. Keep captions, sound controls, skip/replay,
     an accessible static result fallback and a clear New Game action.
   Start only once the terminal state is committed, with gameplay paused.
   Preserve the current factual result dialogs until the footage is available
   and both outcome paths have been tested. Use available free generation
   credits or supplied footage; do not depend on a paid video API.

Validate the opening with actual players (first minute, retention, repeat
play), inspect the physical desk on small and wide layouts, listen to all
resident performances and measure contract versus ordinary barter again.

### World audio distinction (implemented; subjective playtest pending)
- Original settlement names synchronized across print, journal, radio and trading.
- Measured radio and everyday voices, three complete sentences for caravan reports, independent replies.
- Wind in all towns, droids, two scales of aircraft, indigenous pack beasts only under The Union.
- Faction-specific frontline alerts and dignified once-per-visit Union hospitality.
- Reassess relative ambience levels and spoken timing in a real listening playtest.

### Voice cadence and performance (implemented; listening playtest pending)
- Normal connected sentence pace, no blanket slowdown; measured trimming and pitch-preserving mastering.
- Four news leads with different roles and separate replies, new radio and hospitality takes.
- Validate natural stress and character by listening in context; use focused corrections for specific weak lines rather than stretching utterances to fixed slots.
