# Tidefall Corsairs — a pirate game

[![make.fun · best-pirate-game-20261130-1000](https://make.fun/badge/best-pirate-game-20261130-1000.svg)](https://make.fun/bounty/best-pirate-game-20261130-1000?utm_source=github&utm_medium=readme&utm_campaign=best-pirate-game-20261130-1000)
[![rank](https://make.fun/badge/best-pirate-game-20261130-1000/asdjiajuu/tidefall-corsairs/rank.svg)](https://make.fun/bounty/best-pirate-game-20261130-1000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-pirate-game-20261130-1000)
[![reward](https://make.fun/badge/best-pirate-game-20261130-1000/asdjiajuu/tidefall-corsairs/reward.svg)](https://make.fun/bounty/best-pirate-game-20261130-1000?utm_source=github&utm_medium=readme&utm_campaign=best-pirate-game-20261130-1000)

Captain a pirate sloop across a storm-tossed sea. Out-sail rival sloops,
out-gun the galleons that arrive from wave 3, and spend your plunder in the
between-wave shop on swifter sails, an extra cannon, or a reinforced hull.
Coins and chests drift toward your ship; island beaches hide buried treasure;
storm cells telegraph their lightning with a gold ring — get clear or take
the bolt. Every 400 score, reinforcements sail in.

## How to play

Open `game/index.html` in a desktop browser (or serve `game/` over HTTP).
No network, no build step, no accounts — every sound is synthesized with
WebAudio and every sprite is drawn in code.

| Key | Action |
|---|---|
| W / ↑ | Sail (accelerate) |
| A D / ← → | Steer |
| S / ↓ | Slow down |
| SPACE | Fire a cannon volley |
| P | Pause |
| M | Mute |
| R | Sail again after a shipwreck |

On touch screens a virtual joystick steers and a FIRE button shoots.

## The game

- **Waves:** sink every enemy to clear a wave, then shop. Wave 1 is 3 sloops;
  each wave adds a sloop, and galleons (90 hull, 3-ball volleys) join from wave 3.
- **Combo:** kills and pickups within 4 seconds raise your multiplier up to x5.
- **Treasure:** sail close to an island beach (watch for the X) to dig up 150 points.
- **Storms:** two cells drift across the sea. A gold ring means lightning is
  charging — anything inside when it strikes takes 10 damage, friend or foe.
- **Shop:** Swift Sails (+12% top speed), Extra Cannon (+1 ball per volley,
  max 5), Reinforced Hull (+25 max hull and a 50-point repair).
- **Lives:** 3. Lose your hull and you respawn at the centre; lose all three
  and the tide takes you.

## For the judge

`main.ts` (Node 22, standard library only) hands the game in: it copies
`game/` and `screenshots/` to `/output` (or `$MAKEFUN_OUTPUT_DIR`) and
writes `/output/dossier.json` with the vendored make.fun library. The
dossier is deterministic — two runs write byte-identical files, and no
timestamp is ever recorded. Screenshots are best-effort: the dev-phase
scorer runs in a pure Node image with no Chrome, so a missing render is
recorded in `skippedScreenshots` and the hand-in still exits 0.

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
node --test tests/logic.test.mjs   # 15 logic tests
```
