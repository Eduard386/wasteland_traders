# Development

Node 24 supports the TypeScript rule modules used directly by the headless
tests and simulations. Use `npm ci`, `npm run check`, `npm test`, and
`npm run build` before publishing. The Vite dev server is `npm run dev`.
The game has no server and makes no network requests for simulation data.

## Ownership boundaries

- `src/lib/playerRules.ts`: new game, legitimate barter, rest, bankruptcy,
  journey orchestration and terminal campaign/exile checks. Both UI and headless players use these rules.
- `src/lib/markets.ts`: warehouse stocks, production/demand, per-unit price
  and basket quote. No saved market-price projection.
- `src/lib/worldEvents.ts`: one deterministic daily update. Industry,
  epidemics, fires, harvest, freight and road activity have separate modules.
- `src/lib/war.ts`: territorial ownership, independent relations, physical
  supply expenditure, frontier battles and conquest. `contracts.ts`: funded
  requests, escrow, delivery/deadline/capture settlement and reputation.
- `src/lib/travel.ts`: provisions, escort tender, physical trip and theft.
- `src/lib/roadServices.ts`: goods-funded, delayed road work, settled once on rest
  or arrival; charges inventory up front, validates local contact range and
  known reports, and changes the same hazards, closures and future freight.
  `reputation.ts` centralizes crossed-threshold notifications for contracts and sabotage.
  Closing hostile gates voids accepted inaccessible contracts and releases escrow
  once; notebook presentation filters hostile requests without rewriting archive.
- `src/lib/roadThreat.ts`: real shared road hazard; `values.ts` uses the
  same stock-based price rule for cargo valuation and escort fees.
- `src/lib/broadcasts.ts`, `marketRumors.ts`: publish world-side observations.
  `intelligence.ts`: receive/filter reports and interpret player knowledge.
  Market rumors are shared only between settlements of the same current faction;
  frontier danger radio and dated capture reports remain available.
  `localNews.ts`: first-hand city observations; `newsText.ts`: news prose.
  `journal.ts`: immutable dated recordings; `notebook.ts`: flat presentation;
  `notebookTimeline.ts`: deterministic real-time reveal schedule.
- `src/state/store.ts`: Zustand transaction/controller layer, persistent
  world/player/personal map notes/committed trip/notebook arrival timestamps/briefing state/daylight scene, current-day bazaar bids, merchant demand consumption, requested good and paused note-clock timestamp.
  Phase derives from the trip, campaign result, exile, bankruptcy or opening briefing.
  The briefing blocks actions and begins the first news clock on acknowledgement. Selection and escort dialog are ephemeral.
- `src/lib/tripPresentation.ts`: frozen departure view and path geometry.
  A journey updates real state exactly once before its animation; dismissal
  and completion only reveal the precomputed outcome and receive arrival news.
- `App.tsx`: tabletop composition and modal layer. `BarterPanel` + `useTradeDraft`
  handle the offer. Each commodity has one photographic card face and
  retains its deterministic individual tilt; `MapScreen`, `RoadNoteMenu`, `PencilNotes`, `pencilMapNotes`,
  `mapGeometry` and `JourneyMarker` handle marking and travel. Twelve towns
  occupy an irregular north/south layout on the narrow vertical atlas; printed
  town names convey ownership and hostility through their ink color beside
  independently shaped built-up settlement outlines (no settlement circles or faction legend). The desktop and phone atlas images
  are preprinted from the exact surveyed road curves and varied settlement footprints using `node scripts/bake-atlas.mjs`
  (Node 24, Inkscape, DejaVu fonts and ImageMagick 7). The source is the new weathered blank
  `road-atlas.webp` sheet. `scripts/atlas-geography.mjs` defines the fictional Cedar Valley
  survey: river/floodplain, topographic contours from an elevation field, woods, farmland,
  highway classifications, bridges, rail and faint historical minor roads and ghost settlements.
  Historic infrastructure is print only, never an additional game route. `atlasLayout.ts` aligns the clickable field and
  adjacent label anchors with both images, and the manifest regression test checks geographic source, substrate and output plates. Only road hover highlights, names, graphite route ink, animation and notes are live. A bold handwritten "I'm here" arrow is the sole location indicator (no extra marker rings); the
  road-note layout reserves this space above each town. Travel duration is
  shown only on the Travel button, with actionable warnings when necessary. `notebookReception.ts` snapshots available and active deliveries with news, then
  assigns a seeded mixed receipt order once per day. `DeliveryNote` reveals its
  heading, immutable terms and one-way acceptance checkbox on the same timeline as
  other notebook entries. Accepting or resolving a request annotates the saved
  record rather than removing or relocating it; still-open contracts are recorded
  on the next day as fully written entries above the new reception queue (no writing time or pencil sound). Active deliveries are authoritative; `syncDailyDeliveries` repairs missing snapshots and preserves contracts resolved en route. Each request has a single one-way checkbox: the checked Accept delivery label stays unchanged until the player reaches the destination, where Deliver replaces it. Expiry and due dates are not displayed, deadlines still apply, and accepted orders cannot be abandoned. Successful delivery preserves the checked `Deliver` label; `Payment received.` is written underneath immediately, letter by letter with the shared pencil sound while the recipient voice plays. Previously completed receipts render fully written, including after reload, without replaying audio or adding a duplicate note. Later events append after the existing sequence; `BriefingDialog` explains the campaign goals and `CampaignDialog` renders conquest or exile. Pencil notes
  are player-authored, with collision-aware label placement on a fixed-size atlas. Dense handwriting scales down rather than creating a scrolling sheet. Barter cards fit both pane dimensions; only the notebook scrolls internally. Click a road
  to add or erase one of the four note types. Road services are a separate
  submenu with explicit goods costs and confirmation; annotations never pay
  or affect simulation. Hostile settlements are disabled; roads incident on
  hostile cities have no hit targets and cannot be marked, erased or funded.
  Existing annotations are preserved; leaving an occupied hostile town for
  an accessible neighboring city remains possible. New marks reveal their label
  letter by letter, then draw the arrow in sync with pencil Foley. Erasure removes the saved mark
  immediately and fades its visual imprint with two seconds of eraser Foley. `FieldDesk` and `TravelNotebook` present notes. The journal is a real-looking
  top-bound spiral notebook asset (`desk/field-notebook.webp`, transparent 760×1110),
  rendered with nine-slice CSS border-image (115/33/80/33 source pixels) so
  the spine, layered paper edges and corners remain proportional. The layout
  and dynamic lines, handwriting and controls are inside the same rotated
  outer object (-3° desktop, -1° phone). Reserved space accounts for the
  rotation; the journal still scrolls independently.
  `KeepsakeDisplay` scatters larger photographic service and relief medals,
  a sealed thank-you letter, a certificate tucked under the notebook, and a
  fabric fire crew patch at fixed independent positions. Detail clicks open
  the actual issuer and reason; same-type gifts share a small layered pile.
  Narrow layouts leave the working surface unobstructed.
  `AmbientAudio` and `useGameEffects` manage audio separately from rules.
  `useWritingSound` follows the actual typed letters and punctuation pauses.
  Road encounters use separately AI-generated dry English dialogue and gunshot Foley, mixed into two prerecorded scenes. The encounter channel is independent of ordinary UI effects. Contract acceptance and delivery play separate AI-recorded English dialogue after the successful store action; departure and committed arrival (including returning to the origin) play recorded engine ignition/shutdown on a separate channel.
  `useRadioPlayback` plays AI-recorded English voice snippets with band-limited
  speech and recorded receiver squelch/interference, without a duplicate transcript. Late broadcasts appear only on their original historical page; firsthand
  observations stay on their actual observation day. Dates of late reports are
  spoken from a composable number bank. Radio playback is independent of
  ambient audio and sound effects. After road names or report wording change,
  record new timed phrase takes and pack with `python3 scripts/pack-radio-bank.py <manifest.json>`
  (NumPy and FFmpeg). Use `scripts/pack-faction-renewal.py` for civic clips and `scripts/pack-world-voices.py` for the new radio, news and world sound banks from verified privately retained recordings. Each of the 24 faction/settlement combinations requires one complete sentence with no separately spliced name or faction; every capture playback begins with its original game day, even on replay. Road reports now use one complete route statement followed by one complete incident statement. All 24 current complete sentences are now bundled. Missing exact sentences use dated written notes without a false recording.
  Tests reject uncovered road variants and require an exact faction name for capture playback.
- `scripts/player-strategies.mjs`: headless strategy policies use shared legal
  actions, current market, public topology and recorded notebook observations.
  Their estimates are not hidden simulation state. Headless policies assume
  the player has waited for all recorded news; UI real-time delay is presentation only.

## Saves

Only the current schema is supported. The v19 namespace resets older entries
so carried delivery records and inline completion statuses start consistently. The internal commodity key remains
`scrap` to preserve the established economic rules and deterministic balances. The save namespace can be changed when
rules/schema change; no migration is required. Within one version reload
must not reroll an encounter, duplicate payment, progress time, or rewrite
historical observations. Current save includes the departure snapshot while
travel is in progress. Never store a competing copy of derived prices or
independent screen/robbery flags.

## Checks

The Node test suite exercises deterministic economy/event rules, conservation,
reception locality, journal history, guard payments, route closure and return,
phase persistence and map-note interactions. It does not replace browser
interaction and visual/audio checks. Review tabletop layout at desktop and
narrow widths, card clicks, road hover, note menu add/erase, multiple annotations, escape/close dialogs,
travel marker pause/resume and audio activation. Run the seeded balance
benchmark after changing physical rules; use a separate holdout seed range.

### Tabletop reception and animation

The square printed atlas is fitted uniformly inside a stable map frame, with the graph and hit targets following identical print fractions. The notebook matches its source 760:1110 aspect ratio and slightly overlaps the free edge of the atlas; the spiral and paper scale with its width. All physical objects share a top-left light source, short contact and progressively softer cast shadows; cards use their true 318:480 ratio. Flying card images keep their unrotated dimensions, center and start/end angles under the same light field. The phone uses a separate square atlas and notebook above it. Twelve independently generated 1672×941 photographic city-specific surfaces crossfade only after the committed arrival; only current, directly connected and visited surfaces are requested to avoid twelve full-size transfers on initial load; deskView freezes the departure surface during a trip. useCardFlights maintains independent presentation-only card movements with logical trade draft quantities remaining authoritative. The selected direct road is traced in ordered black graphite dashes along the printed curve, then a two-stroke cross is drawn at its destination. Both fit the single 1.62-second pencil effect. Switching targets or arriving erases the route and cross over two seconds; rapid switching preserves only the portion already drawn. A pending trade disables travel without inserting a layout-shifting warning. newsSpeech builds spoken reports from immutable report data and four distinct lead voices and four listeners in a separate bank of 24 short responses. Origin, destination and cargo are independent complete sentences spoken by the same lead; the listener speaks after a natural pause. The reception clock starts handwritten notes two seconds after the reply; radio has no conversational response and sounds a distinct squelch/static arrival cue. The settlement soundscape uses a shared decoded bank of civilian Foley in every city (droids, heavy slow aircraft, fast small aircraft, coughs and rare crying), with original desert pack animals only under The Union, plus urgent shouted commands, running boots, distant gunfire, bullets, rare explosions and screams only in cities connected to opposing settlements. The House uses an electric siren and The Union a traditional low warning horn, based on live ownership; neither alarm is heard away from the front. Every town has an independent continuous wind layer. The Union offers dignified hospitality as a once-per-visit spoken event, with eight distinct lines and no inventory change. The first frontier effect is gunfire after 3.5–7 seconds; later gaps vary by location and clip length. Passing sounds move across the stereo field; the incidental mix is attenuated while dialogue or radio is active. Departure, mute and hidden tabs stop scheduled scenes. The current utterance catalog is scripts/world-voice-script.json; pack verified takes using scripts/pack-world-voices.py. Civilian and frontier Foley is packed separately by scripts/pack-settlement-audio.py from measured boundaries in scripts/settlement-audio-manifest.json; the private raw recordings are not distributed. Runtime presentation never advances the simulation.

### Daylight (presentation only)

The daily simulation and road lengths, supply costs, contracts and random encounters are unchanged. The new game starts in morning light. An isolated seeded arrival stream selects a different morning/day/evening/night scene only when the committed trip is revealed, including a return after an encounter. A day of waiting retains the lighting, and the current scene persists across reloads. DeskLighting crossfades four fixed, noninteractive gradient layers over the entire tabletop (paper and cards included). Night adds a warm, diffuse localized pool over the atlas and notebook, with the barter region dimmer but still readable. Reduced-motion users receive an immediate transition. Existing saves without a scene default to morning.

### Audible bazaar

The notebook is the normal trading interface. The old card barter component
remains available for explicit comparison/debugging via `?manual=1`, not a
normal-game bypass of the limited market. Click any of the six inventory icons
(even at zero) to open Trade and request that good; clicking the active icon
again clears the request. Requests prioritize the chosen good (72% target
selection when affordable and not urgently hungry), never reveal stocks,
create goods, change the quote, or reset demand. Each of the six player request
lines is a separate recording. Merchant speech waits for the inquiry to finish.

`bazaar.ts` enumerates one-for-one and mixed payment/receipt baskets using
marginal warehouse quotes. One-good quantities reach the physical stock/cargo
bounds; two-good baskets and a fragmented-payment fallback cover every
individually affordable stocked good. Target coverage is chosen before sound,
merchant preferences, or lot style; unrequested stock types are also offered.
New proposals never exceed the player's available cargo, market stock,
warehouse capacity or actual exchange value. A firm previously announced quote
keeps its terms and survives marginal price changes but expires if any
quantity is no longer physically available. Transfers use the same atomic
`settleFirmBarter` path as the old panel (including civic aid).

Six persistent local merchant identities use the six established recorded
actors. Profiles differ in preferred payments, quote generosity, mixed/large
lot frequency and patience (two or three distinct offers each, 14 in total
per city/day). All seen terms, including declined, expired and completed bids,
consume the budget and cannot recur that day. Five offers may be active or
announcing at once. The finite history and selected request survive reload
and tab changes; day advance and travel reset them. No new game days pass
from listening or rejecting. Exhausted demand is communicated on the page;
no-ration traders who can neither secure supplies nor complete a contract
cannot remain indefinitely in a dead-end market. The previous offer can
still be accepted at its original price if available.

Trade pauses Notes reception and local scripted dialogue, not ambient Foley.
Offers play complete AI-recorded exact terms with the correct merchant actor
when available. If the exact legal basket is not recorded, the same actor
introduces a real offered good and the exact quantities are written in the
notebook. Browser speech synthesis has been removed entirely. Prefer exact
recordings when compatible with the chosen target, price and merchant quota;
the recording bank is never a stock or feasibility gate. Compound voice banks
and six player inquiries are bundled separately; no words/numbers are
stitched together. The precise `Get xN Good and xM Good for ...` terms then
write into the notebook. Audio can be muted without preventing play.
Original manifests and packing code live in scripts/. The current save
namespace is v19; old v18 runs are intentionally not imported.

### Successful barter handshake (native alpha video)

On successful `executeTrade` or `dealBazaarOffer`, BarterPanel acknowledges the committed exchange once, cancels card flights,
clears the draft, and plays the handshake. Notebook acceptance plays the
existing item click and the accepted offer's merchant-specific recorded “Deal!”
on the dedicated trade channel. The hidden manual panel retains its older
confirmation only. The superseded photographic WebP poses,
Canvas motion sampler and sprite animations have been removed.

`src/assets/barter/handshake.webm` is a silent, 90-frame, 30 fps VP9 alpha
video (1360×2400, exactly three seconds). The source is the supplied
360×640, 24 fps trader footage. Its natural withdrawal runs backwards for
the approach, followed by the real clasp and forward release/withdrawal.
The blue screen has been keyed out, the colour spill reduced, the footage
rotated uniformly for overhead entry. The original footage is restored
locally using Real-ESRGAN general 4× V3 (20% normal-strength and 80%
weak-denoise weights), preserving fine skin and garment texture more clearly
than the superseded FSRCNN pass. The motion edit is identical; repeated source
frames share the same restoration. Confidence-weighted optical-flow alignment
stabilizes only the high-frequency luma residual in reliably tracked interior
pixels, without blending silhouettes or changing the motion. Mild luma
sharpening, blue-spill reduction and a smoothed alpha matte finish the video.
The original audio is discarded. The first and last frames are fully
transparent. The restored detail is estimated; the source remains 360×640.

The asset and its JSON calibration are discovered at build time. The JSON
records measured width, height, grip width and clasp centre in video pixels,
plus the measured safe vertical band. This band excludes exposed
source-frame and rotated crop edges across the entire clip, not only the clasp.
The grip spans three unrotated goods-card face widths, adjusted uniformly up
to 3.7 to keep the screen inside that band. Clamp the vertical position only
as needed, keeping the clasp near screen centre while hiding the clipped
elbows above and below the viewport. If the layout cannot fit within the
scale limit, or reduced motion is enabled, skip the visual rather than stretch
the hands. The noninteractive portal retains its
original aspect ratio and stays below desk lighting. Tests verify asset
discovery, sizing, optional-asset fallback and the unchanged trade commit
and sound flow. Frame review shows two arms consistently; individual
fingers can be hidden by the clasp. Live browser visual/decoding review
is separate from these automated checks.


## Faction identity and settlement dialogue

`factionEconomy.ts` defines ownership-sensitive freight reserve, route risk,
escort, dispatch priority, contract payout and periodic physical supply
expenses. All warehouse changes use the same stock as trade and war; no
presentation system modifies stock or reputation. `factionSound.ts` chooses
ambient conversations from current ownership, five standing bands (neutral,
friendly, trusted, suspect, hostile), actual local expenses, current crises,
arrivals, received reports and recent captures. A six-day occupation memory
can include a former resident's voice; on recapture it follows the newest
owner. Grievances about safe passage and requisition are fictional character
opinions, not additional world events; opposing residents question claims.
Forty-eight complete English phrases are recorded with four distinct
character voices (two male and two female). The scripts and measured
packing pipeline are in `scripts/faction-dialogue-script.json` and
`scripts/pack-faction-audio.py`; the generated MP3 voice reels and two
seamlessly looped faction atmosphere beds are in `public/assets/ambience`.
No name or cargo-word inserts. A central Web Audio scheduler plays
conversations with natural pauses, rotates ordinary dialogue, transitions
the faction bed with ownership, stops speech for foreground voices and
radio, and ducks background while pencil writing is audible. Ordinary
settlement Foley and frontier-only combat remain available. Mute, departure
and hidden tabs stop scheduled playback. A real browser listening pass
remains necessary; automated checks cover selection and assets, not voice
acting or perceptual loudness.

## Player stakes, residents and keepsakes

- `opening.ts` seeds a local outbreak (zero medicine, low exchangeable stock),
  a real nearby export surplus and a modest funded civilian request before
  freight, with ordinary marginal prices unchanged. The rumor is an opening
  quote, not a guarantee of arrival price. The one local request uses the
  existing contract escrow but has no faction reputation effect, and its
  expiration incurs no political penalty. Saving the hometown ID is part of
  schema v14; the paper Home annotation survives all arrivals and captures.
- `homeAudioBank.ts` contains two generated voices (eight whole lines) on a
  compact home-contact reel. The opening pair precedes ordinary conversation;
  new reports start after a four-second opening-only grace period so voices
  can finish. The clinic receipt uses Mae's own complete line. No city-name
  or commodity word splices and no runtime TTS. Private source reels are
  not shipped. `pack-home-audio.py` validates silent joins and normalizes
  the recordings. Acoustic/acting quality still needs listening review.
- `residents.ts` registers Mae and Len in the initial town. Home identity is
  fixed; Mae can leave under opposing occupation and return on recapture.
  Len stays. Personal reflections require an intercepted home capture
  report, and the epilogue reports real ownership, entry access, delivered
  clinic goods and last-known absence, not invented deaths.
- `civicAid.ts` tracks player-provided stock conservatively through every
  stock-changing daily stage, including contract escrow, civilian relief,
  military use and freight. These are provenance counters, not extra goods.
- `legacy.ts` holds personal visits, delivered amounts and keepsakes; awarding
  requires verified, materially assisted clinical treatment, completed
  repairs/fire containment, sustained relief or faction trust. Only
  the issuer can revoke its official medal in a town it controls, after the
  player's reputation falls below trusted and at least eight additional rival
  delivery or battle-consumed units have been recorded. Civilian gratitude is
  retained. No enemy checkpoint takes a medal. The departure snapshot hides
  future arrival awards. No migration from v12.
- `residents.ts` and `residentAudioBank.ts`: two persistent named residents per
  town; one leaves if occupied and can return on recapture. The 96 complete
  recorded utterances are loaded in twelve local banks, not assembled from
  word fragments. Contextual voice events use actual visit and assistance data.
- `KeepsakeDisplay` shows photographic keepsakes at separate positions on the desk with issuer and
  reason on inspection. Both terminal dialogs show factual personal outcomes.

## Serev Basin setting pilot

See [WORLD_DESIGN.md](WORLD_DESIGN.md). `pilotWorld.ts` owns the pilot
settlement descriptions and deterministic Hollow Tide cycle.
`advanceWorld` passes its production loss to the existing physical stock
update; pricing, freight, and contracts use the same inventories.
`receiveNotebook` adds local, dated observations and deduplicates repeated
phases; the settlement-audio hook selects complete contextual recordings.
The normal game includes the pilot settlements. `?pilot=1` restricts the
random starting town to the two pilot IDs and isolates the save key.

The opening delivery grants a clinic thank-you letter as part of the same
transaction; actual medical treatment still uses civic-aid accounting.
The save merge can repair a missing letter from a proven completed home
delivery without duplicating a reward or changing payment/reputation.

### Setting expansion

`settlementSetting.ts` describes ten towns beyond the two pilot towns; all twelve use the same
local setting profile for notebook landmarks and sound selection. Nerath
and Kethram have their own source beds; all twelve have distinct layer
ratios using existing recordings. The environment bus crossfades and ducks
under dialogue and writing. New AI field recordings still need transfer.
TableSurface waits for image load and retains the opaque prior plate during
arrival; eight replacement surfaces are bundled.
No old conventional livestock/vehicle calls are selected in these towns. `factionCulture.ts` describes the existing
ownership-dependent economic policies; notebook reception learns local
customs and political observations once, with one setting observation
per city/day. `cultureDialogueBank.ts` contains indexed full lines,
loaded by the same interruptible conversation bus as existing residents.
The four reference photographs in `art/settlements` are not deployed to
GitHub Pages and do not create a new UI panel.

`node scripts/simulate-hollow-tide.mjs 100 40` uses an opt-out only at
the simulation rule boundary; normal gameplay always enables the Tide.
Matched economy results are documented in WORLD_DESIGN.md.

### Severe original-world iteration and freight

`tideLoadingSuspended` gates new affected-good loads before the physical
inventory/expense transaction; never pauses a loaded caravan. Simulation-only
flags isolate production and loading. `tideDispatchNotice` checks direct
adjacency and same faction before adding a warning to the normal reception
queue. Urgent warnings outrank permanent new scenery; once-per-day setting
note and deduplication still hold. Existing local ambience quiets during the
active Tide. `node scripts/simulate-tide-logistics.mjs 100 40` compares
physical export/arrival and importer scarcity across the three modes.

The two atlas plates are deterministically rebaked from the same physical
substrate and interactive geometry with an original Serev freight survey and
drier exposed strata. Map selection, road paths and ownership names remain
the authoritative game state. No new asset delivery dependency.

### House Vareth and The Union faction identity

Internal faction IDs remain north/south; public names are centralized in
FACTION_NAMES, capture text in captureSentence. House Vareth begins with six
settlements and first offensive; The Union can counterattack normally. Both
are local factions of the same people. The exterior support is political
backstory, not a separate unsimulated supply source. Save key v21 starts
fresh campaigns. Capture reports render as notes unless the full correct
sentence is present in RADIO_WAR_BANK. Older radio names are not aliases.
housePatrolScene uses existing recorded boots and short orders outside
the front; recent occupation raises frequency. Obsolete political clips
and overtly welcoming greeting takes are not selected. The new scripts in scripts/faction-renewal-script.json have 15 bundled civic
phrases and all 24 capture reports. The authorized transfer placed originals
in the workspace even though its acknowledgment failed; exact byte counts,
decoding and signal boundaries were verified. Subjective listening was unavailable.

### Voice cadence and acting
The normal target for speech is connected conversation, about 135–150 words/minute, with natural phrase boundaries and no global pitch-lowering playback rate. The two new lead actors have intentionally contrasted performances (dry, direct veteran; incisive, imposing keeper). Radio and hospitality were re-recorded with tightly timed independent full sentences; the prior speech reels are mastered with conservative quiet-gap reduction and pitch-preserving tempo adjustment only when the measured speech is unusually slow. Effects/loops are excluded. The master procedure is `scripts/refine-voice-pacing.py`, with an untouched source tree and the privately saved take manifest; accepted new keys/words are catalogued in `scripts/character-voice-script.json`. All durations and offsets are regenerated together, and reel URLs include a revision to prevent stale cache mismatches. Keep subjective listening checks separate from measurable cadence, signal and bounds checks.
