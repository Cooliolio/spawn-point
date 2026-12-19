# Spawn Point

Be reborn as a random person. Every roll uses real-world odds. See `PLAN.md` for the full plan; this covers build steps 1–3.

```
npm install
npm run data   # rebuild public/data/*.json from the World Bank + UN M49 (prints a sanity summary)
npm run simulate  # 100k lives → public/data/tiers.json (re-run after changing stages or data)
npx tsx scripts/tune-race.ts 300  # Impossible mode: the bot plays 300 courses; reports wins and margin over the leader
npm test       # engine, stage and tier tests (fails if tiers.json is stale)
npm run dev    # plain text UI; the life is in the URL: /#seed=k3j9x2
./scripts/make-icons.sh  # redraw the icons and the link-preview image from scripts/art/*.svg
```

## Layout

- `scripts/build-data.ts`: downloads and cleans source data → `public/data/` (committed). Literature rates for variations and twinning are in this file, with sources.
- `src/engine/`: `rng.ts` (cyrb128 + sfc32), `stage.ts` (`defineStage`, weighted pick), `pipeline.ts` (`runLife`), `rarity.ts` (score, formatting, rarest-possible search).
- `src/stages/`: one file per stage. Order is set in `src/stages/index.ts`; bump `ENGINE_VERSION` when it changes.
- `scripts/simulate.ts` + `src/engine/tiers.ts`: tier thresholds at the top 50 / 20 / 5 / 1 % of simulated lives, compared against the one-decimal score the player sees.
- `src/anim/`: one GSAP animator per stage (`sperm`, `country`, `sex`, `variation`, `twins`, `birthday`) plus the `total` reveal. Shared pieces: `drama.ts` (build-up, reveal FX, hold times by rarity), `fx.ts` (dim, shake, particles), `worldmap.ts` (1:110m world map, Equal Earth).
- `src/stages/wealth.ts` + `src/anim/wealth.ts`: wealth class, the last roll. Your household's place in your country's income (or consumption) distribution, shown as a global class: Extreme poverty (< $3.00/day, the World Bank's international poverty line), Low income ($3.00–$8.30, its upper-middle-income line), Middle ($8.30–$28, its prosperity standard), Upper-middle ($28–$54), Global top 10% ($54–$162) and Global top 1% (≥ $162). Dollars are per person per day in 2021 PPP, for 2024. The top lines are the world's 90th and 99th percentiles, computed in `npm run data` from the World Bank Poverty and Inequality Platform (PIP). The ladder shows the country's distribution with the world's share for comparison. Poverty results are revealed quietly, without confetti.
- `src/game/`: Impossible mode, where you play the sperm race yourself. `race.ts` holds the rules (course built from `${seed}:race`, physics, acid, mucus walls, white blood cells, the fork, the leader) and draws nothing; `raceview.ts` draws it on a canvas and reads input; `bot.ts` is an autopilot that tests use to prove every course can be won. Lose and the life is never born: try the same life again or be reborn. A win puts an "Impossible" stamp and your time on the card. The race never touches the game RNG, so the life is the same either way.
- `src/anim/lifecard.ts`: the life card. It flies in face-down, flips and counts up the score. Border and glow follow the tier; epic gets a sheen, legendary a holographic foil. The card tilts towards the pointer, or with the phone on mobile (iOS asks for permission on the first tap). The art is the country's outline from the world map. "Copy link" shares `#seed=…`, which replays the whole life.
- `src/anim/companions.ts`: companion cards, dealt beside the life card as a hand (`buildHand` in `lifecard.ts`). Each companion collects a few stages' results (`stageIds`) so the life card keeps its room; their lines come from each result's `details`. Companion cards are never scored and get no tier colours, foil, glow or sound. Today there are two, Health and Traits (both Normal mode); body, circumstances or family cards join by adding a spec to `COMPANIONS`. Click a card at the side, or the tabs under the hand, to bring it to the front.
- `src/audio/sfx.ts`: generated Web Audio sound effects. `src/settings.ts`: speed and mute, saved in localStorage.
- `src/components/rebirth-app.ts`: the app shell that plays the stages in order.

## Controls

- Speed: Normal / Fast (2.5×) / Instant (no animations). With `prefers-reduced-motion`, the default is Fast, there's no screen shake, fewer particles and a softer flash.
- Click the stage or press Space to skip a stage (the sperm race skips to its flash first). Esc skips to the end.
- At Normal speed, each stage stays on screen after its reveal: a "Next in 6 s" countdown (`HOLD_SECONDS` in `rebirth-app.ts`) moves on by itself, or click / Space to go on sooner. Fast and Instant don't wait.
- Animations only use `Math.random`; the game RNG is untouched, so skipping or changing speed never changes the life.

Impossible mode (toggle at the top, saved): steer with the mouse or ↑/↓ (W/S), hold the mouse button, Space or Shift to sprint. On touch screens drag to steer and hold the Sprint button. Esc gives up. There is no skipping.

## Rolling many at once

Click the Spawn Point title, or "← Start" in the controls, to go back to the start screen with a fresh life waiting (at any speed; from the calculator it returns to Arcade). The start screen shows a target: your best score against the rarest possible score for the mode, with a bar between them. "See the rarest life" opens that life as a full card in a dialog (`rarestLife` in `rarity.ts` replays the rarest path through each stage's `resultFor`). Only lives watched to the end set a best, so Roll ×10 does not. Bests are kept per mode in localStorage (`src/game/best.ts`) and reset when the game version changes, because new stages or data change every score. A finished life that beats your best gets a "New personal best" tag.

"Roll ×10" (10, 25 or 50) rolls that many lives instantly and shows them as a grid of cards, rarest first, with a count per tier. A "+health, traits" badge marks the extra cards in a life's hand. Click a card to watch that life. It is off in Impossible mode, where every life needs its own race.

## Modes

`src/modes.ts` lists the modes: Arcade, Normal and How rare am I? (ready), Hyper-realistic (coming soon, shown disabled in the picker). A mode is a list of stage ids plus how it's played. Each stage has a kind: `neutral` results are scored; `health` and `loss` results are shown with a "not scored" tag and never count toward the score, tiers or the rarest possible life. `npm run simulate` writes tiers for every ready mode that rolls. Links carry the mode: `#seed=abc123&mode=normal` (Arcade has no `mode=`).

### Normal mode: conditions at birth

Normal is Arcade plus three unscored stages, rolled after wealth: conditions present at birth and colour vision (`src/stages/health.ts`, kind `health`), and traits you are born with (`src/stages/traits.ts`, kind `trait`). They are shown calmly (no sound, particles, banners or rarity colours), never scored, and kept off the life card: they get their own Health and Traits cards in the hand. "Hide extra cards" leaves both out.

**Conditions at birth** (`health.json`, built by `scripts/health-data.ts`): heart defect, cleft lip/palate, neural tube defect, sickle cell anaemia, hearing loss, clubfoot, thalassaemia and congenital hypothyroidism, each at its rate for the country (country → region → world). Clubfoot and thalassaemia are placed by WHO region, from the vendored `scripts/sources/who-regions.csv`. Down syndrome is still left out: its rate at birth depends on the mother's age and on how many pregnancies are screened, which varies hugely by country, so it waits for Hyper mode's mother's-age model.

The card has room for about five rows, not eight: anything found comes first, then the conditions most common where this baby was born, then one "N more checked" line. The full list with every rate stays in the stage's info text, under the results list.

**Traits** (`traits.json`, built by `scripts/traits-data.ts`): sickle cell trait (carrier) and red hair. Sickle cell trait is derived from the sickle cell anaemia rate under Hardy–Weinberg (anaemia is q², carriers are 2q(1−q)), so the two figures stay consistent; it lands around 21% in Nigeria and 25% in Gabon, matching published carrier rates.

Every trait carries a **quality badge**, because the data behind them is not equally good: `✓` solid (large studies or official statistics), `~` estimate (reasonable studies, but regional or with gaps), `?` rough (a commonly repeated figure with no strong source). Red hair is `?` on purpose: no country counts hair colour, and published estimates for Scotland alone run from 5% to 14%. The badge is part of the row label, and the card footer spells the three out.

Each condition is rolled independently at its rate for the country, so the stage's outcomes are every combination. Rates come from `health.json` (`scripts/health-data.ts`), resolved per country as country → region → world by `getStat()` (`src/data/stat.ts`); the info text says which level was used.

| Condition | Level | Source |
|---|---|---|
| Congenital heart defect, 9.41 per 1,000 | world (2010–2017) | Liu et al. 2019, Int J Epidemiol |
| Cleft lip and/or palate, 1.08 per 1,000 | world | Salari et al. 2022 (0.30 lip + 0.33 palate + 0.45 both) |
| Neural tube defect, live births only | region (10 regions, 2015) | Blencowe et al. 2018, results dataset |
| Sickle cell anaemia (HbSS) | country (190), else region | Piel et al. 2013, Table S2 (2010), vendored in `scripts/sources/` |
| Permanent hearing loss in both ears, 1.1 per 1,000 | world (screening in very highly developed countries) | Butcher et al. 2019 |
| Colour vision deficiency, 4.38% of boys, 0.64% of girls | world | Ophthalmology 2025 meta-analysis |

Left out for now: Down syndrome (no sound worldwide live-birth figure; it waits for the mother's-age model in Hyper-realistic) and congenital blindness/cataract (no clean birth-prevalence source yet). `npm run data -- --only=health` rebuilds `health.json` alone.

### How rare am I? (the calculator)

`src/components/rarity-calculator.ts`. The player picks their own answers instead of rolling; every field is optional. `evaluatePicks()` (`src/engine/evaluate.ts`) scores them with the same stages and data as the game:

- Each row is the chance of that answer given the answers above it, so the rows multiply to the joint chance.
- A skipped field is summed over when a later answer depends on it: with no country, twins and wealth use the birth-weighted world average.
- The birth year (optional) swaps in that year's births by country and sex ratio from `history.json` (UN World Population Prospects 2024, 1950–2023; other years use the nearest). Twins (2010–2015), variations and wealth (2024) have no yearly data.
- The score includes the sperm race everyone alive won, so it sits on Arcade's tier scale. "People like you" leaves it out.
- Nothing is sent or stored. A share link holds only the fields the player leaves ticked; if any are hidden, it carries the total score (`r`) and the hidden count (`n`) instead. A shared score lower than the visible answers allow is ignored.

`npm run data -- --only=history` (or `--only=history,health`) rebuilds just those files, from the country list already on disk.

## Rules that keep seeds replayable

- Each stage draws exactly one number from its own stream, seeded from `${seed}/${stageId}`. Nothing else may use it. So a stage's roll never depends on which stages ran before it: the same seed gives the same country, birthday and wealth in every mode, and adding a stage changes no other roll.
- `roll()` is derived from `outcomes()`, so the rarest-possible search and the real rolls can't disagree.
- A life depends on the engine *and* the data, so the game version is `ENGINE_VERSION + dataVersion` (a hash of the JSON).

## Link previews and icons

`index.html` has the link-preview tags (Open Graph and X cards) and the icons. The preview image and the canonical link use the full address `https://spawnpoint.cooliolio.com`, so change them there if the site moves.

The pictures are drawn in `scripts/art/` (`icon.svg`, `og-image.svg`) and rendered into `public/` by `./scripts/make-icons.sh` (needs `rsvg-convert` and ImageMagick). The rendered files are committed, so the Docker build doesn't need either tool.

Results are shared as `#seed=…` links. Link previews never see the part after `#`, so every shared link shows the same preview, not that life's card.
