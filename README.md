# lantern-depths

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/giewijaya/lantern-depths/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/giewijaya/lantern-depths/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

Lantern Depths — a maze escape in five dark depths. You are a lantern-bearer descending procedural mazes (recursive backtracker with braided loops, every depth seeded and reproducible): explore and your explorer's map fills in as you go, collect gems, find the brass key that unchains the glowing exit gate, keep your lantern fed with oil flasks, and dodge the shades — they hunt by scent through the corridors — and the spike traps. Each depth has its own palette and atmosphere, from the Mossy Entrance to the Dark Below, and mazes, shades, traps and oil drain all scale as you descend. Every run is timed and counted; speed, few moves, hearts kept and a fully mapped maze all feed the score and the star rating. Vanilla JS + Canvas, synthesized WebAudio sound, no libraries, no network — plain static files.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 — move with WASD or the arrow keys, click a corridor to pathfind there, hold Shift to sprint (it burns oil faster), R restarts the depth, P pauses, M mutes.

## Build the hand-in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
