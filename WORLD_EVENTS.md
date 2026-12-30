# World events and intelligence

Twelve settlements and twenty-one undirected roads, initially split between
two factions. The graph is public; exact
remote stocks, active hazards, NPC cargo, arrival times and expiry dates are
not. Every simulated day advances actual inventory/event/logistics state.
Seed, day and full random scope make outcomes reproducible without sharing
random streams between unrelated processes.

## Physical causes

| Cause | Actual consequence and recovery |
|---|---|
| Drought | Destroys half of food/water reserves at onset; depresses production until expiry. Lost goods are not restored. |
| Dust storm | Named geographic region covers several roads; trips departing on impacted roads take twice the ordinary travel time and provisions. NPC freight has the same departure-time delay. Lasts two to four days; overlapping storms do not multiply. |
| Needlefly swarm | For one or two days, ground journeys cannot depart on intersecting roads; existing NPC freight waits until the swarm disperses. Guards cannot make the route safe. |
| Sunstatic | Two to four days of obstructed remote radio reception in town interiors within the affected region. The local interference warning and firsthand city observations remain accessible. Recent relevant messages can be heard after clearance, dated to their observation. |
| Glasswind | Two to four days. Departing traders use one actual spare part to repair wear, or spend one extra day (and its provisions) without one. NPC freight schedules an extra maintenance day. Affected settlements consume one spare part per day and seek repairs. |
| Sporefall | Two to four days. Settlements within the area consume up to two medicine units per day and post higher-priority medical requests. |
| Named bandit gangs | Five geographically stable independent bands; at most two active threats; busy valuable corridors attract danger through decaying actual traffic. Active gangs raise baseline hazard. |
| Patrols | Up to three patrols; routine patrols and patrols after gang departure only on roads connecting settlements of the same faction. A capture that divides the two ends immediately withdraws the patrol, with a dated radio report. Patrolled road hazard is 15% of baseline and new gangs cannot occupy that road. |
| Breakdown | Stops affected specialty output and new exports; consumes actual spare parts, then labour time. |
| Epidemic | Medicine treatment reduces severity; untreated outbreaks worsen, suppress production and may spread on actual caravan arrival. |
| Warehouse fire | Destroys real stock and suspends affected exports; containment requires actual water, otherwise continuing losses. |
| Hollow Tide | A predictable ten-day phase cycle; two active days reduce Vardesh parts and Sarnuk water output, and stop new NPC bulk loads of those goods. Previously loaded convoys and player trade remain possible. No stock or expenses are deducted for a blocked load. |
| Harvest | Short extra growing window: real water and workers/storage are required; other crises can limit realized extra food. |

A new game includes drought, a dust storm and an eligible local patrol. Subsequent regional events share a 24% daily trigger, a cap of two active phenomena and at most one needlefly swarm at a time; the affected regions are selected deterministically. Departure time is committed for the player, so an event beginning after departure does not retroactively invalidate a trip. On ordinary
roads an unescorted ambush targets 50–80% of marked cargo value, on a gang's
road 75–100%; indivisible cards and available cargo may make realized loss
different. A successful robbery with remaining cargo takes at least one item.
A solo ambush has a 50% seeded return chance; hired guards repel robberies
without theft or forced return. Escorts do not remove storm delays. NPC
freight faces the shared physical road hazard, with its own escort logic.

These numbers are tuning parameters, not displayed in the game.

## Information flow

1. World simulation publishes immutable dated reports; no reading action
   changes physical events or quotes.
2. Reception is automatic on town entry or a day of waiting. City news is
   within the current settlement and its direct neighbors; road news requires
   an incident road; regional onset and clearance reports appear as audio-only radio intercepts (arrival cue and playable waveform) and reach the entire basin, except that active local Sunstatic delays other remote bulletins. Capture bulletins are received globally, with the capture date spoken on every playback. The atlas uses current ownership, not ownership at the time of an archived broadcast. NPC sightings describe the final delivery leg with an 85% observation chance, giving direction and cargo type, not quantity or a guarantee of arrival.
3. Notebook records routine news only on its observation day; a relevant
   previously unheard capture, road threat or neighboring ongoing crisis can be noted
   later on the original dated archive page, never on the current page.
   Regional notices are an exception: a newly heard active or clearance bulletin stays on the current day with its original observation date, so it can be acted upon. Superseded starts are not caught up. First-hand city crisis observations
   contain actual treatment/repair/containment details at reception.
4. Each observation day has a flat list of entries in seeded random reception order:
   captures, road warnings, raids on freight and patrols arrive as playable radio recordings with a short arrival squelch. Regional onset and clearance warnings take priority ahead of routine news, are written in full and automatically play their recorded dispatch after the arrival cue, with an optional replay; when an effect has no recording, the cue and written warning are still received. There
   are no headings by city or road. Ordinary reports are written letter by
   letter, with graphite sound that pauses at punctuation. Ordinary reports are
   voiced by a rotating cast before the handwritten entry starts two seconds later. A caravan bulletin finishes with the cargo sentence, without a listener response.
   Reception starts ten real seconds after arrival/rest; the queue does not
   interrupt unfinished writing or narration. The audio tracks are on-demand
   AI-recorded English speech from an offline voice bank with receiver noise and squelch. No text or
   duplicate date caption accompanies the tracks: the original date of a late
   report is spoken in the audio itself. An intentional click can play a track
   even when background sounds are muted. A failed track can be retried.
   Current-town ordinary market rumors are omitted; the player can inspect
   actual card counts. Historical pages show recorded entries in full and can
   receive late broadcasts on their original dates. An archive page for a day
   spent travelling has no invented city visit. Only today reveals entries on
   the timed reception schedule.

Market broadcasts sample genuine stock-quote categories after world update:
shortage, abundance and easing. A city samples at most once per two days,
normally with a 70% chance; transitions outrank reminders, and simultaneous
opposite extremes may both appear. No price or exact quantity is published. Market broadcasts do not forecast prices.
The separately dated Hollow Tide dispatch notice can warn about tomorrow’s physical
loading suspension in a directly connected same-faction town; it cannot expose hidden
stock or promise a shipment arrival. The public player map shows no generated hazard markers; faction ownership, hostile status and the front
are public. Road hazards have only
manually drawn pencil annotations, which do not affect the simulation. Named regions can carry several separate manually added effects at once and can be marked or erased independently of road notes. The physical
simulation can change before a report is heard.
