# Wasteland Traders

A first-person frontier barter game. Listen to news, trade finite goods, choose
one of two forward roads and live with the consequences.

[Play the game](https://eduard386.github.io/wasteland_traders/).

- **Routes:** choose a destination, write up to six personal notes, hire guards,
  travel alone or wait a day.
- **News:** current local and reachable-city information, audio intercepts and
  delivery requests. Reports may disagree; they are not guaranteed predictions.
- **Rewards:** recognition earned through deliveries.
- **Rug:** physical goods, no money; click an item to request it from a merchant.
  Deal or decline a floating offer. Traders draw from finite city stocks.
- **Survival:** travel spends Fuel Cells; Supplies are used automatically over
  time. Dust doubles travel time. Guards protect against theft.
- **Factions:** House Vareth and The Union coexist in all twelve cities; local
  influence and personal reputation are separate.

## Development
Install Node dependencies with `npm ci`; run `npm run dev` for local development,
`npm test` for regression tests, `npm run build` for type checks, lint and bundle,
and `npm run simulate:circuit -- 30` for seeded strategy/economy simulations.
The current save namespace is retained across maintenance releases.

See [ROADMAP.md](ROADMAP.md), [DEVELOPMENT.md](DEVELOPMENT.md) and [ECONOMY.md](ECONOMY.md).
