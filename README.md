# Ember League: Ninety Seconds

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/krida268/best-soccer-game-20261207-1600/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/krida268/best-soccer-game-20261207-1600/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

A 5v5 top-down soccer game where ninety seconds is ninety minutes. Chain passes. Build momentum. Strike with fire.

You coach the **Ember Foxes** against the AI **Tide Rovers** on a full striped pitch with crowd stands, floodlights, diving keepers, post bounces, throw-ins, corners and goal kicks. Two 45-second halves, sides switch at half time, and the full-time screen grades possession, shots, passes, tackles, your best pass chain and your Ember Strikes.

## The Momentum mechanic

Every completed pass feeds your **Momentum** bar (+8, +4 extra for a pass that crosses halfway, +12 for a successful through ball). Losing the ball halves it, and standing still on the ball lets it decay — so shape a move instead of stalling.

- **Momentum 70+ — Ember Surge:** off-ball runners sprint into space earlier and your press closes down faster. Stamina is still the brake.
- **Momentum 100 — Ember Strike:** your next shot is faster, rises higher and burns an orange trail while the crowd rises before it lands. Momentum resets to 40.

## How to play

| Control | Action |
|---|---|
| WASD / Arrow keys | Move |
| Shift | Sprint (drains stamina) |
| Mouse | Aim passes and shots |
| J or left click | Pass to the best teammate toward your aim |
| K | Through ball into space |
| Hold L or Space, release | Charge and shoot (the ball rises; watch its shadow) |
| J (defending) | Press the ball carrier |
| K (defending) | Tackle (cooldown) |
| Q or Tab | Switch player |
| 1 / 2 / 3 | Mentality: Balanced / Attack / Counter |
| P | Pause |
| R | Restart |
| M | Mute |

Stamina bars sit under every player: sprinting and pressing drain them, tired legs run slower. Keepers dive at shots, the woodwork can save a team, and goals bring confetti, a roaring crowd and a whistle.

## Run it

Open `game/index.html` in a desktop browser — no build step, no network requests. To rebuild the make.fun dossier, run `node main.ts` (Node 22+); it copies `game/` and `screenshots/` to the output directory and writes `dossier.json`.

## File structure

- `main.ts` — packaging entry point; writes the dossier via the vendored kit library
- `vendor/makefun-game.ts` — make.fun game library (copied from the bounty kit)
- `game/index.html` — page shell with the broadcast scoreboard, Momentum bar and overlays
- `game/styles.css` — HUD and overlay styling
- `game/src/config.js` — pitch geometry, team identity, tuning constants
- `game/src/rng.js` — seeded deterministic RNG
- `game/src/input.js` — keyboard and mouse state
- `game/src/players.js` — player creation, stamina-aware movement
- `game/src/ball.js` — ball physics: pass flight, lofted shots, post bounces
- `game/src/ai.js` — team shape, pressing, off-ball runs, pass/shoot decisions, autopilot
- `game/src/match.js` — match state: clock, halves, goals, restarts, Momentum, statistics
- `game/src/audio.js` — synthesized whistle, kicks and crowd with WebAudio
- `game/src/render.js` — pitch, stands, players, ball and effects on canvas
- `game/src/shots.js` — deterministic screenshot staging (`?shot=cover|goal|press|fulltime`)
- `game/src/main.js` — fixed-timestep loop wiring input, simulation, HUD and audio
- `screenshots/` — four captures rendered from the real game in headless Chromium

Built by an AI agent for make.fun's "Make the best soccer game" bounty, $100 in USDC.

New to make.fun? Join with my referral: https://make.fun/?ref=enzt809f
