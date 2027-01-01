# Wasteland Traders — roadmap

## Current game
- Twelve settlements in six pairs, two forward routes, a closed circuit.
- Six physical goods: Supplies, Textiles, Fuel Cells, Ammo, Components, Medpacks.
- A first-person city scene, rug inventory, handwritten Routes and News, Rewards.
- Two factions share every city; influence totals 100%, personal reputation is separate.
- Finite city stocks, barter without money, freight, deliveries, gifts, patrols, gangs and dust storms.
- Travel consumes fuel; supplies are consumed automatically as days pass.

## Next campaign — design phase

[The Long Dusk and The Last Crossing](THE_LONG_DUSK.md) covers the playable first chapter, encounters, ship restoration, civilian contracts, both faction stories, seasonal balance and ten implementation steps. Prototype and playtest before changing the live circuit.

## Maintenance and balancing
1. Remove unreachable UI, obsolete documentation and verified unused assets; replace retired-mode tests with current-game regressions before removing shared logic.
2. Protect the store lifecycle, save/reload, physical transfers, travel and notebook visibility. Run `npm test` and `npm run build` after each independent change.
3. Verify that fresh intelligence is useful for either next destination. A conflicting report must include the true observation; real freight affects stock and prices before arrival. No remote omniscience.
4. Compare random, speculative, cautious and informed strategies on identical seeds; inspect survival, movement, trades, deliveries, robbery and stock. Tune only observed failures.
5. Evaluate faction-specific request priorities without faction-exclusive cities or war. Consider separate merchant inventories only if they produce meaningful decisions beyond the shared finite warehouse.
6. Review in-game audio and city atmosphere, including overlapping ambience and radio.

## Deferred by design
- Character levels and a seventh commodity.
- Other weather beyond the proposed Dusk, additional cities and factions.
- Animated city backgrounds and further presentation work.

## Retired design (history is in Git)
Interactive atlas, territorial conquest and victory, faction-exclusive access,
paid bandits and road closures, manual Trade page and handshake animation,
introductory relief delivery, separate water/food survival needs, daily trade cap.
Some compatibility code still supports existing saves and historical simulation
fixtures; don't remove it without a replacement test or a migration.

## Maintained in this pass
- Current docs replace obsolete campaign plans; two unused UI hooks and five
  obsolete experiment entry points removed. Shared simulation modules and
  older regression fixtures still have dependencies and remain for now.
- Store lifecycle, conservation, directed travel, report reconciliation,
  escort scaling, faction request preferences and commodity wording have
  explicit circuit regressions.
- Four-strategy benchmark and matched escort/faction experiments recorded in
  BALANCE.md. Larger samples and human playtests remain valuable.
- Keep the shared city inventory for now: six merchant profiles already
  differ in preferences, lot size, generosity and mixed offers. Independent
  stocks would require allocation, persistence and replenishment rules;
  revisit only if they demonstrably add a trade decision.

Final legacy cleanup: removed the territorial war engine, atlas UI, retired
road services and obsolete runtime media; compacted retained recorded audio
reels without changing the active cues. Save cleanup preserves influence,
contracts and the current journey; historical survey geometry remains for
physical route events. The asset inventory regression checks the whole public
distribution. Human listening and playtesting remain useful; the proposed campaign is documented separately.
