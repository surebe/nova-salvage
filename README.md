# NOVA SALVAGE

[![Competition](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)
[![Rank](https://make.fun/badge/best-arcade-game-20261201-2000/surebe/nova-salvage/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)
[![Reward](https://make.fun/badge/best-arcade-game-20261201-2000/surebe/nova-salvage/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)

A 3D arcade salvage run built for the [best-arcade-game bounty on make.fun](https://make.fun/bounty/best-arcade-game-20261201-2000).

A star is collapsing into a purple nebula and throwing off its nova cores. Fly the salvage ship SALV-07 — teal hull, gold trim, glowing cockpit, twin engines burning orange — through the wreck field in a real-time 3D chase view: grab the glowing cores, shred what gets in your way, and don't get shredded. Cores chain into a multiplier up to ×8 — but one hit resets it to ×1, so the scoring pays for flying dangerously close.

## Play

Open `game/index.html` in a browser (or serve the repo root and visit the page).

- Fly: WASD / arrow keys (the ship auto-flies forward through the field)
- Aim: mouse
- Fire: hold click / Space
- Pause: P
- Instant restart: R
- Mute: M

## Features

- Real 3D in raw WebGL — no engine, no libraries: every ship is built from lit primitives in code, the nebula is a painted sky with layered billboards and two star fields, and explosions throw real light onto the hulls around them
- Five enemy types with readable, escalating patterns per wave: Drifters that chase and shoot, Darts that stalk then lunge, Weavers that sine across your line, Splitters that burst into two fast minis, and Mine-layers that hold back and seed the lane — plus the Bulwark, a dreadnought mini-boss with a health bar on every 5th wave
- Risk scoring: chained core pickups raise a multiplier up to ×8, near-miss grazes pay a bonus, and any hit resets the multiplier to ×1
- Feel: particle explosions with tumbling debris, engine-flame glow, screen shake, damage vignette, floating score text, and a death banner that names exactly what killed you and on which wave
- Instant restart (R), pause (P), a title screen with the best score, and a game-over screen showing the final score, wave reached, best combo and cores collected
- All sound is synthesized with WebAudio; the only image file is the painted nebula backdrop — no libraries, no network requests
- Deterministic screenshot scenes via `?shot=cover|action|boss|gameover`

Plain HTML/CSS/JavaScript with a hand-written WebGL renderer — no build step, no network references.
