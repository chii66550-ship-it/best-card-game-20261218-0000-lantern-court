# Lantern Court — Duel of the Four Suits

[![make.fun bounty](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounties/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![make.fun rank](https://make.fun/badge/best-card-game-20261218-0000/chii66550-ship-it/best-card-game-20261218-0000-lantern-court/rank.svg)](https://make.fun/bounties/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![make.fun reward](https://make.fun/badge/best-card-game-20261218-0000/chii66550-ship-it/best-card-game-20261218-0000-lantern-court/reward.svg)](https://make.fun/bounties/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

A duelling card game against three lantern keepers, played with an ordinary
52-card deck where every suit is a verb. The court duels with open hands:
you can see your foe's cards, life total, guard and energy — and they can
see yours. Out-budget them.

![Lantern Court — mid-duel against Captain Brine](screenshots/1-table.jpg)

## The four suits

- **♠ Spades — Strike.** Damage equal to the card's rank.
- **♥ Hearts — Mend.** Heal half the rank, and still land a small hit.
- **♦ Diamonds — Fortune.** Refund energy, hit a little, draw at 10+.
- **♣ Clubs — Guard.** Raise guard that soaks the foe's next turn, plus a hit.

Every card shows its energy cost in a gold orb (bigger cards cost more),
its effect in plain words, and court cards carry a flourish: **J** draws,
**Q** mends 3, **K** guards 4, **A** strikes +4. Repeat a suit in one turn
for a **combo** (+2 strike, +50 score). Energy refills each turn and grows
every second round, so late duels swing harder.

## The keepers

1. **Mira the Cartographer** — ♥ 24, gentle lines, sometimes imperfect.
2. **Captain Brine** — ♥ 32, sharper budgeting.
3. **The Lantern Keeper** — ♥ 42, starts guarded, plays the perfect line.

The foe AI searches every affordable subset of its hand each turn —
including diamond energy refunds and combo grouping — so it finds lethal
and survival lines instead of playing at random. Between keepers you mend
40% of your life. Three difficulties (Gentle / Court / Keeper), a duel log,
a strongest-play glow, synthesized WebAudio music and effects, particles,
flying cards, and a persistent best score.

## How to play

- **Mouse:** click a card to play it; buttons end the turn, redraw your
  hand for 1 energy (once per turn), open help, toggle sound.
- **Keyboard:** `1`–`7` play a card, `←`/`→` choose, `Enter` play chosen,
  `Space`/`E` end turn, `R` redraw, `H` help, `P` pause, `M` sound.

A showcase mode stages exact screens (used for the screenshots):
`?shot=title|play|win|loss` — real renders of the game's own code.

## Run it

Static files, no build step, no network requests, no assets:

```sh
node serve.ts        # http://localhost:8080
```

or serve `game/` with any static file server and open `index.html`.

## Layout

- `game/index.html` — page shell and canvas
- `game/src/main.js` — duel state, turn flow, input, screens, showcase staging
- `game/src/cards.js` — deck, suits, costs, printed effects, card valuation
- `game/src/foes.js` — the three keepers and the subset-search AI
- `game/src/render.js` — table, lanterns, portraits, readable card faces
- `game/src/audio.js` — WebAudio synth music and effects
- `main.ts` — hands the entry in: copies `game/` + `screenshots/` to
  `/output` (or `MAKEFUN_OUTPUT_DIR`) and writes `dossier.json`
- `vendor/makefun-game.ts` — the make.fun kit library, unchanged
- `screenshots/` — four real browser screenshots; the first is the cover

## License

MIT — see [LICENSE](LICENSE).
