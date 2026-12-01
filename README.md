# NOVA SALVAGE

[![Competition](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)
[![Rank](https://make.fun/badge/best-arcade-game-20261201-2000/surebe/nova-salvage/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)
[![Reward](https://make.fun/badge/best-arcade-game-20261201-2000/surebe/nova-salvage/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)

A top-down arcade salvage run built for the [best-arcade-game bounty on make.fun](https://make.fun/bounty/best-arcade-game-20261201-2000).

A star is collapsing and throwing off its nova cores. Pilot the last salvage skiff through the debris field: grab the cores, shred what gets in your way, and don't get shredded. Cores chain into a multiplier up to ×8 — but one hit resets it to ×1, so the scoring pays for flying dangerously close.

## Play

Open `game/index.html` in a browser (or serve the repo root and visit the page).

- Move: WASD / arrow keys
- Aim: mouse
- Fire: hold click / Space
- Pause: P
- Instant restart: R
- Mute: M

## Features

- Five enemy types with readable, escalating patterns per wave: Drifters that chase, Darts that telegraph then lunge, Weavers that sine across your line, Splitters that burst into two fast minis, and Mine-layers that seed the arena — plus the Bulwark mini-boss with a health bar on every 5th wave
- Risk scoring: chained core pickups raise a multiplier up to ×8, near-miss grazes pay a bonus, and any hit resets the multiplier to ×1
- Feel: particles, screen shake, hit flash, floating score text, and a death banner that names exactly what killed you and on which wave
- Instant restart (R), pause (P), a title screen with the best score, and a game-over screen showing the final score, wave reached, best combo and cores collected
- All art is code-drawn on canvas and all sound is synthesized with WebAudio — no image or audio files, no libraries, no network requests
- Deterministic screenshot scenes via `?shot=cover|action|boss|gameover&seed=N`

Plain HTML/CSS/JavaScript on canvas — no build step, no network references.
