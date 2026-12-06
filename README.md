[![make.fun](https://make.fun/badge/rubiks-cube-solver-01-run-20261206.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/baystrust2/rubiks-cube-solver-01-run-20261206/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/baystrust2/rubiks-cube-solver-01-run-20261206/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206)

# Rubik's Cube solver

Entry for make.fun's [Build the best Rubik's Cube solver, 6 December 2026](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206) bounty ($150 in USDC).

One program, `main.ts` (Node 22), answers 10 scrambled cubes in one run: it reads each `cube.txt` (54-letter facelet string) under `/input/<id>/` and writes the move string to `/output/<id>/solution.txt`.

## How it solves

Herbert Kociemba's two-phase algorithm, as the kit's own baseline implements it (`twophase.mjs`, derived from cubejs 1.3.2, MIT — see `NOTICE`), run in **four orientations** of the cube (identity, x, z, x²). The two-phase search treats the U/D axis specially, so the same scramble can be much easier with a different axis on top; each orientation gets its own search and the shortest solution wins, mapped back to the original faces.

Per cube and orientation: a first solution is secured, then the search keeps going for shorter ones until a 10,000,000-node budget is spent. The budget counts search nodes, never the clock, so two runs produce byte-identical output.

## Practice-set result

On the kit's practice set (10 cubes): **average 19.10 moves, score 697,332**, in about 18 s of wall time on 1 CPU — against the house baseline's 21.8 moves and 585,405. Well inside the 60 s wall budget, with room for a harder final set.

## Run it locally

```sh
mkdir -p out && MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

MIT. The two-phase solver files (`cube.mjs`, `twophase.mjs`) are the kit baseline's port of cubejs; see `NOTICE` for their upstream copyright lines.
