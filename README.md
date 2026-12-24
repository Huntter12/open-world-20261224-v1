# Sunfall Vale — Lantern Courier

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/Huntter12/open-world-20261224-v1/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/Huntter12/open-world-20261224-v1/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

An original open-world delivery adventure that runs in a desktop browser
from static files, with no network request. You are the lantern courier of
one bright valley — Port Lumen and its striped Sunspire Lighthouse in the
south-west, the pine shade of Bramblewood in the north-west, snowcap peaks
and Crystal Falls in the north, the red terraces of Mesa Roja in the
north-east, Mirror Lake and its long bridge in the south-east, and the
Lantern Festival grounds in the meadow between them all.

Cross the vale **on foot or by sun-cart**, follow the **dotted route** the
road network draws for you, talk to the eight townsfolk, and finish **six
tasks** — a parcel for the lighthouse keeper, sunpetals from the pinewood, a
medicine run from harbor to mesa, three bells, eight lantern shards from the
lake shore — before lighting the Grand Lantern and letting every mailed-in
wish fly.

## Play

Serve `game/` with any static file server and open it in a desktop browser,
or just open `game/index.html`. No build step, no dependencies, no network.

| Input | Action |
|---|---|
| WASD / arrow keys | Walk; drive and steer the sun-cart |
| Shift | Run (drains stamina) |
| Space | Dash-hop |
| E | Talk, hop in/out of the cart, pick up, ring, light |
| Mouse click | Drop a waypoint — the dotted route redraws itself |
| Right-click | Clear the waypoint |
| M | Full vale map (click it to set a waypoint) |
| Mouse wheel | Zoom |
| H / P / N | Help / pause / sound on-off |
| R (in pause) | Restart the day |

The task panel always names your current task with a compass arrow and
distance; the labelled minimap shows every landmark, your route, and the
task star. Rewards are real upgrades: Swift Boots, a Honey Flask for deeper
stamina, and a Turbo Coil that makes the sun-cart sing. Sun coins hide
around every landmark for couriers who wander.

## How it is built

- `game/index.html` — the page; a single canvas, keyboard and mouse.
- `game/src/world.js` — the hand-placed valley: landmarks, the road graph
  (Dijkstra routing drives the dotted route), houses, townsfolk, collectible
  spots, and the pre-rendered multi-biome terrain.
- `game/src/main.js` — the game: six-task quest chain, walking/running/
  dashing with stamina, sun-cart driving with distinct handling, wandering
  NPCs with dialogue, collisions, camera, minimap and full map with mouse
  waypoints, HUD, particles, pause/help/win states, and deterministic
  `?shot=` staging used for the screenshots.
- `game/src/audio.js` — synthesized WebAudio: a plucked pentatonic loop,
  soft bass, an engine hum that follows cart speed, and hand-made effects.
  No samples.
- `main.ts` — the make.fun hand-in program (Node 22, standard library):
  copies `game/` and `screenshots/` to the output directory (cleaning only
  its contents, never the directory itself) and writes `dossier.json` with
  the vendored library in `vendor/makefun-game.ts`, copied unchanged from
  the competition kit.
- `screenshots/` — four real renders of the game's own code: the courier
  above Port Lumen with the route to the harbor, driving the Mirror Lake
  bridge, talking with Lookout Ana on Mesa Roja, and the full vale map.

Everything — theme, names, art, sounds — is original to this entry.
MIT licensed; see `LICENSE`.
