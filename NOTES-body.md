# Body and family — what I built while you slept

On branch `body`, commit `1cf4632`. **Nothing was pushed and `main` is untouched**, so the
live site is unchanged. 75/75 tests pass, typecheck and build are clean.

Try it: `npm run dev`, then Normal or Hyper-realistic mode.

## The four new rolls

| Roll | Where from | Scored? |
|---|---|---|
| **Height** | NCD-RisC, mean height at 19, 2019, 200 countries | yes, by 2 cm band |
| **Handedness** | a meta-analysis: 10.6% left-handed | yes |
| **Siblings and birth order** | World Bank births per woman, modelled | yes |
| **Who was there at the birth** | World Bank skilled birth attendance | **no** |

They all land on a new **Body** card in the hand, beside Health, Traits and Survival.

## Four decisions I made on my own

You were asleep, so these are mine, and any of them can be undone.

1. **Blood type is left out.** Your plan warns the usual per-country table carries a
   "factual accuracy disputed" notice, and I couldn't trace ~200 countries to primary
   sources overnight. It's the one plan item I skipped on purpose.
2. **Handedness has two outcomes, not three.** The meta-analysis's mixed-handedness
   figure comes from a different classification, so mixing them would be sloppy. Mixed
   handedness is mentioned in the info text instead.
3. **One height spread per sex worldwide** (7.0 cm men, 6.5 cm women) rather than per
   country. The means are solid, the spread is an assumption, so the card is marked an
   estimate and the footer says so.
4. **The birth setting is never scored**, like the conditions at birth. Being born
   without a midwife is a circumstance, not a prize, and a "legendary!" reveal for it
   would be tasteless. It's also silent when someone trained was there, which is most
   births — no reveal for the ordinary case.

## One rule I broke, deliberately

There was a test asserting *"Normal mode scores exactly like Arcade"*. That held because
everything Normal added — health, colour vision, traits — was unscored. Height,
handedness and siblings are ordinary neutral facts, so they count, and the same seed now
scores higher in Normal than in Arcade.

I kept the rule that actually mattered. The test now asserts directly that **Arcade's
shared rolls are identical in both modes** and that **nothing of kind `health` or `trait`
is ever scored** — which is why the old rule existed in the first place. Tiers are
per-mode anyway and have been re-simulated.

If you'd rather Normal stayed score-identical to Arcade, the fix is one line: make the
three body stages unscored too.

## On the family model

Poisson with the country's births per woman is the obvious choice and gets the common
cases right, but its tail is hopeless — it makes a family of twelve in Japan a
one-in-280-million event. I moved 2% of the weight to a long tail averaging four
children. A large family is now uncommon rather than impossible (about 1 in 4,700 in
Japan), and the mean only shifts 2%.

Families are then weighted by how many children they hold, because you're a child drawn
at random, not a family drawn at random. The result: the average child in Japan is one of
2.4, in Nigeria one of 5.4. Both believable.

## Checks

- 20,000 simulated lives: left-handed 10.7% (expected 10.6), mean male height 170.1 cm
  (world mean 170.2), unattended births 18.3% (expected 18.5).
- Netherlands tallest at 1.838 m, Timor-Leste shortest at 1.601 m — both match published
  figures.
- Watched every new reveal in the browser and fixed what I found: the hand thumbs pointed
  the wrong way, two captions sat under the countdown pill, the average line ran off the
  chart, the card's "Not scored" badge was lying, and one value was truncated.
