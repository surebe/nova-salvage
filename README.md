# NEON RUSH

[![Competition](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)
[![Rank](https://make.fun/badge/best-arcade-game-20261201-2000/surebe/nova-salvage/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)
[![Reward](https://make.fun/badge/best-arcade-game-20261201-2000/surebe/nova-salvage/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)

A 3D arcade midnight run built for the [best-arcade-game bounty on make.fun](https://make.fun/bounty/best-arcade-game-20261201-2000).

Midnight, rain, and a neon city that never dries. You drive a red GT coupe down a wet six-lane highway in a real-time 3D chase view: thread between five rival cars, chain the gold coin trails, and graze bumpers for near-miss bonuses that push your multiplier to ×8. Every fifth stage the traffic vanishes and the BIG RIG — a full-size semi truck — rolls out for a one-on-one duel: it weaves across the lanes and drops cargo crates, and you have one stage length to get past it.

## Play

Open `game/index.html` in a browser (or serve the repo root and visit the page).

- Steer: A/D or arrow keys (the car auto-accelerates)
- Boost / brake: W/S or up/down arrows
- Pause: P
- Instant restart: R
- Mute: M

## Features

- Real 3D in raw WebGL — no engine, no libraries: every car is a custom lofted body (tapered nose, glass cabin, spoiler, lit tail bar) built vertex by vertex in code, and the city is wrapped in painted neon-facade textures with a painted skyline backdrop
- Five rival cars with their own shapes and temperaments — the yellow Viper supercar, blue Comet sedan, green Mamba, white Ghost and black Phantom — braking when you tailgate and changing lanes on their own clocks, five on the road at once
- The BIG RIG duel every 5th stage: one truck, no traffic, a duel meter on screen, lane-blocking weaves and dropped crates; pass it for a 1,500-point bonus before the stage runs out
- Risk scoring: coin chains and near misses raise a multiplier up to ×8; a crash costs one of 3 lives, resets the multiplier, and the death banner names exactly what wrecked you and on which stage
- Feel: rain streaks, tyre spray off every car, wet-road reflection streaks under every light, headlight pools, speed FOV kick, screen shake, damage vignette and floating score text
- A title screen with the best score, and a game-over screen showing the final score, stage reached, best combo and coins collected
- All sound is synthesized with WebAudio — a speed-tracking engine note plus coin, near-miss, crash and jingle SFX; no audio files, no network requests
- Deterministic screenshot scenes via `?shot=cover|action|boss|gameover`

Plain HTML/CSS/JavaScript with a hand-written WebGL renderer — no build step, no network references.

The repo name predates the pivot: this entry began as a spaceship game and was rebuilt as NEON RUSH in the same repository, so the history shows both.
