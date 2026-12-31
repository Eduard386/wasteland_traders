# Development

The production entry point is src/App.tsx. Zustand state and persisted campaign
transactions live in src/state/store.ts. The store uses the directed circuit
mode; some older pure engine modes are still exercised by historical tests.

- playerRules/travel/survival: physical transfers, trip resolution and supplies.
- markets/bazaar/contracts/freight/worldEvents: finite stocks, quoted offers,
  delivery payments, simulation and actual cargo.
- broadcasts/marketRumors/intelligence/journal/notebookReception: publishing,
  reception, player knowledge and written records. Keep truth separate from claims.
- Routes/FieldDesk/CityScene/MarketOffers: live game interface.
- AmbientAudio and audio banks: independent sound layers and recorded speech.

Before publishing: run all tests and production build, then exercise the
current circuit store and rendered app. Check actual GitHub Pages deployment
and keep changes independently revertible. Preserve save schema and randomness
streams unless a separately tested migration or balancing decision is needed.

Old territorial-campaign/harvest and pre-circuit strategy entry points were
retired in favor of the four-strategy circuit benchmark. Shared historical
test helpers are retained while they remain imported by regression tests.
