# makefun-racing-game-20261202

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/alfeindumalang/makefun-racing-game-20261202/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/alfeindumalang/makefun-racing-game-20261202/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Sirkuit Sawah — an original top-down racing game set on a country circuit looping the rice fields. Drive the orange Komodo car from the back of a four-car grid, brake early for the kerbed corners, slip past Garuda, Cendrawasih and Anoa, and finish 3 laps before the 100-second clock runs out.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network requests, no downloaded assets: every sprite is drawn with canvas shapes and every sound is a WebAudio oscillator beep.

## How to play

- **Drive:** Arrow keys / WASD — Up gas, Down brake/reverse, Left/Right steer; or hold the left mouse button for gas and point at the road ahead to steer
- **Start / restart:** Space, Enter, or click MULAI BALAPAN
- **Pause:** P or Esc, or the II button — **Sound:** M
- **Win:** finish 3 laps before the clock runs out — 1st place takes the JUARA SIRKUIT! screen
- **Lose:** the 100-second clock hits zero before you cross the line for the third time
- **Grass slows you down:** cutting a corner onto the rice-field verge caps your speed, and the soft wall beyond it scrubs it further — brake early for the red-and-white kerbs
- **Bumping costs speed:** trading paint with a rival shoves you both, so overtake cleanly down the side the rival is not on

## Layout

- `main.ts` — the entry program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json` with the vendored make.fun library
- `game/` — the playable game as static files (`index.html` + ES modules)
- `game/src/` — one file per job: `config` (tuning and palette), `random` (seeded RNG), `track` (the circuit loop, lap and bend math), `audio` (synthesised sounds), `input` (keyboard and pointer), `world` (car physics, rival drivers, collisions, laps), `render` (all drawing, HUD and minimap), `shots` (the screenshot scenes), `main` (boot and the game loop)
- `screenshots/` — four real renders of the game's own code
- `vendor/makefun-game.ts` — the kit's library, copied unchanged

## License

MIT — see `LICENSE`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
