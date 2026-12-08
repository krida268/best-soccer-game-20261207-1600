# Ember League: Ninety Seconds

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/krida268/best-soccer-game-20261207-1600/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/krida268/best-soccer-game-20261207-1600/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

A 5v5 top-down soccer game where ninety seconds is ninety minutes. Chain passes. Build momentum. Strike with fire.

You coach the **Ember Foxes** in a four-team league — Tide Rovers, Gale Harriers and Basalt Bulls — on striped pitches with crowd stands, floodlights, diving keepers, post bounces, throw-ins, corners and goal kicks. Two 45-second halves, sides switch at half time, and every match ends with graded statistics and individual awards.

## The Ember League Cup

- **Career Season (new):** an eight-round league campaign. Play one match per round while the other two clubs settle theirs with the same engine, so the table moves without you. After every round the **transfer window** opens — sign one of three free agents (pace, keeper coaching, engine, finisher, metronome, wall) and the squad keeps that edge all season. Rivals sharpen from round six. Finish top after round eight to lift the Season Shield; the season Golden Boot runs across every fixture.
- **Star moves (F):** the **rainbow flick** pops the ball over the nearest defender and bursts past while he turns; press F mid-shot-charge for the **rabona**, a wrapped-leg strike that bends late and fools the keeper's read. Both feed Momentum and the commentary loses its mind.
- **Goal replays:** every goal replays its last seconds in letterboxed slow motion with a broadcast replay bug before kickoff.
- **Tournament mode:** a four-team knockout. Beat Gale in a crosswind semi-final at Skyport Arena, then win a rain-soaked final at the Grand Ember Stadium against whoever survives Tide vs Basalt (simulated with the same engine). The bracket tracks every result.
- **Captain skills (E, cooldowns):** Kael's **Blaze Dash** leaves a fire trail that stumbles opponents; Maris's **Tidal Surge** shrugs off tackles; Siro's **Gale Cross** switches play in one long ball; Rook's **Stone Wall** extends his defence's tackle reach.
- **Weather physics:** rain makes the ball skid and boots slide; a crosswind bends free balls sideways. Each stadium repaints the pitch, stands and advertising boards.
- **Adaptive defence:** feed one flank too often and the AI shades its shape toward that lane — the ticker calls the read, and your pass choices have to adapt.
- **Stoppage-time drama:** goals from the 80th minute play in slow motion; a late equaliser or winner is a "Stoppage-Time Stunner". Drawn knockout matches go to a **penalty shootout** — aim with the mouse, dive with A/D.
- **Awards:** MVP, Top Scorer, Playmaker, The Wall and Engine, from per-player goals, assists, tackles, saves and distance covered.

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
| E | Captain skill (Blaze Dash for Ember) |
| F | Star move: rainbow flick on the dribble, rabona while charging a shot |
| Mouse + click / A·D | Penalties: aim and shoot / dive left·right |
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
