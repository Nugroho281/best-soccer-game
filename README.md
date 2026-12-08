# Knuckleball Rain — bend every shot past the keeper

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/Nugroho281/best-soccer-game/rank.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/Nugroho281/best-soccer-game/reward.svg)](https://make.fun/c/best-soccer-game-20261207-1600)

**Knuckleball Rain** is a 5-a-side soccer game played in a night stadium in the
rain. One mechanic, one identity: every shot can be **bent in flight** — hold
SPACE to charge, release to strike, then steer the ball with A/D or the mouse
while it flies. The keeper reads the ball's line and commits to a dive, so a
shot that bends *after* the keeper commits is the way to score.

- 5v5 with a real match: pitch, two goals, two teams, scoreboard, a 2-minute
  clock, and full time. Pass (X), sprint (SHIFT, stamina), tackle by pressing,
  AI teammates and a diving keeper.
- Night-rain identity: floodlights, rain, a jumping crowd, and one lime accent.
- Also playable as **Flow Football** (`?mode=flow`, pass chains charge thunder
  shots) and **Golden-Goal Rain** (`?mode=golden`, 60 seconds, next goal wins).

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

Move with WASD/arrows, aim with the mouse, hold SPACE to charge a shot and
steer it in flight, X (or right click) to pass, SHIFT to sprint, P to pause,
R to restart after full time. Screenshots are staged from the real game with
`?shot=cover|play|goal&mode=curve&seed=1`.

## Validated

- Headless balance sims (9 matches per mode, autopilot vs autopilot): goals in
  6/9 matches per mode, home scoring 1-0 / 1-1 / 2-0 — curved close-range
  shots beat the committed keeper, long straight shots get saved.
- Human shot verified with real keyboard input in headless Chrome: Space
  release with the ball fires a live bending shot.
- `main.ts` (Node 22, stdlib only) copies `game/` + `screenshots/` to `/output`
  and writes `dossier.json` with the vendored make.fun library.

## License

MIT — see [LICENSE](LICENSE).
