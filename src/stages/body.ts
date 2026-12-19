import type { BodyFile, HeightFile, SiblingsFile } from "../data/body-types.ts";
import { getStat } from "../data/stat.ts";
import { defineStage } from "../engine/stage.ts";
import type { LifeState } from "../engine/types.ts";

/**
 * Body and family: how tall you grow, which hand you write with, how many
 * siblings you have, and whether anyone trained was there when you were born.
 *
 * The first three are plain neutral facts and are scored like any other roll.
 * The birth setting is not: being born without a midwife is not a prize, so it
 * is shown plainly and never counted, the same way conditions at birth are.
 */

// ---------------------------------------------------------------------------
// Height
// ---------------------------------------------------------------------------

/** Abramowitz & Stegun 7.1.26: good to about 1.5e-7, which is far more than enough. */
function erf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const z = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * z);
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-z * z);
  return sign * y;
}

/** Share of a normal distribution below x. */
function normalBelow(x: number, mean: number, sd: number): number {
  return 0.5 * (1 + erf((x - mean) / (sd * Math.SQRT2)));
}

/** How far out the bands run before the rest is lumped into one open tail. */
const TAIL_SD = 3.5;

export interface HeightBand {
  /** Centimetres; the band covers [from, from + width), or is an open tail. */
  from: number;
  width: number;
  tail: "short" | "tall" | null;
}

/** The mean for this country and sex, and whether it is the country's own figure. */
function meanFor(file: HeightFile, state: LifeState): { mean: number; sd: number; own: boolean } {
  const girl = state.sex === "female";
  const pair = state.country ? file.countries[state.country.iso3] : undefined;
  const means = pair ?? file.global;
  return { mean: girl ? means[1] : means[0], sd: girl ? file.sd[1] : file.sd[0], own: pair !== undefined };
}

/** "1.78 m" — the game is metric, with no second unit to clutter the card. */
function metres(cm: number): string {
  return `${(cm / 100).toFixed(2)} m`;
}

export function createHeightStage(file: BodyFile) {
  const h = file.height;

  /*
   * Outcomes are cached per country and sex. Two reasons: the bands are the same
   * every time they are asked for, and callers compare outcomes by identity — the
   * engine hands back the object it picked, and the rarest-possible search looks
   * its choice up again — so building fresh objects each call would break that.
   */
  const cache = new Map<string, { value: HeightBand; probability: number }[]>();

  const bandsFor = (state: LifeState): { value: HeightBand; probability: number }[] => {
    const key = `${state.country?.iso3 ?? ""}|${state.sex ?? ""}`;
    const hit = cache.get(key);
    if (hit) return hit;
    const { mean, sd } = meanFor(h, state);
    const lo = mean - TAIL_SD * sd;
    const hi = mean + TAIL_SD * sd;
    // Bands are pinned to whole centimetres so the same height always reads the same.
    const first = Math.floor(lo / h.band) * h.band;
    const out: { value: HeightBand; probability: number }[] = [
      { value: { from: first, width: 0, tail: "short" }, probability: normalBelow(first, mean, sd) },
    ];
    for (let x = first; x < hi; x += h.band) {
      const p = normalBelow(x + h.band, mean, sd) - normalBelow(x, mean, sd);
      if (p > 0) out.push({ value: { from: x, width: h.band, tail: null }, probability: p });
    }
    const last = first + Math.ceil((hi - first) / h.band) * h.band;
    out.push({ value: { from: last, width: 0, tail: "tall" }, probability: 1 - normalBelow(last, mean, sd) });
    const bands = out.filter((o) => o.probability > 0);
    cache.set(key, bands);
    return bands;
  };

  /** The height the card shows: the middle of the band, or just inside an open tail. */
  const heightOf = (b: HeightBand) => (b.tail === "short" ? b.from - 1 : b.tail === "tall" ? b.from + 1 : b.from + b.width / 2);

  return defineStage<HeightBand>({
    id: "height",
    chapter: "life",
    key: "height",
    dependsOn: ["country", "sex"],
    outcomes: bandsFor,
    describe: ({ value }, state) => {
      const { mean, own } = meanFor(h, state);
      const cm = heightOf(value);
      const where = state.country ? (own ? `in ${state.country.name}` : "worldwide") : "worldwide";
      const who = state.sex === "female" ? "women" : "men";
      const diff = cm - mean;
      const vs =
        Math.abs(diff) < 1
          ? `about the average for ${who} ${where}`
          : `${Math.abs(diff).toFixed(0)} cm ${diff > 0 ? "above" : "below"} the average of ${metres(mean)} for ${who} ${where}`;
      const label =
        value.tail === "short"
          ? `Shorter than ${metres(value.from)}`
          : value.tail === "tall"
            ? `Taller than ${metres(value.from)}`
            : `${metres(cm)} tall`;
      return {
        label,
        short: value.tail ? label : metres(cm),
        info: `Grown up, you are ${vs}. ${h.info}`,
        sources: [h.source],
        details: [
          {
            label: "Height",
            value: value.tail === "short" ? `under ${metres(value.from)}` : value.tail === "tall" ? `over ${metres(value.from)}` : metres(cm),
            note: `avg ${metres(mean)}`,
            // Marked when two standard deviations or more from the mean.
            marked: Math.abs(diff) >= 2 * (state.sex === "female" ? h.sd[1] : h.sd[0]),
          },
        ],
      };
    },
  });
}

// ---------------------------------------------------------------------------
// Handedness
// ---------------------------------------------------------------------------

export function createHandednessStage(file: BodyFile) {
  const { left, info, source } = file.handedness;
  return defineStage<boolean>({
    id: "handedness",
    chapter: "traits",
    key: "handedness",
    dependsOn: [],
    outcomes: () => [
      { value: false, probability: 1 - left },
      { value: true, probability: left },
    ],
    describe: ({ value }) => ({
      label: value ? "Left-handed" : "Right-handed",
      short: value ? "Left" : "Right",
      info,
      sources: [source],
      details: [
        {
          label: "Writes with",
          value: value ? "Left hand" : "Right hand",
          note: `${(left * 100).toFixed(0)}% left`,
          marked: value,
        },
      ],
    }),
  });
}

// ---------------------------------------------------------------------------
// Siblings and birth order
// ---------------------------------------------------------------------------

export interface Family {
  /** How many children your parents have, you included. */
  size: number;
  /** Where you come: 1 is the eldest. */
  order: number;
}

/** Share of families that come from the long tail rather than the Poisson body. */
const TAIL_SHARE = 0.02;
/** Mean size of a family drawn from that tail. */
const TAIL_MEAN = 4;

/**
 * Family-size weights for 1..cap, before any size-biasing.
 *
 * Poisson with the country's births per woman gets the common cases right — in
 * Japan it puts about a third of women at no children and a third at one, which
 * is close to what is counted. Its tail is hopeless though: it would make a
 * family of twelve there a one-in-280-million event, when such families plainly
 * exist. So 2% of the weight is moved to a geometric tail averaging four
 * children, which leaves the body alone and makes a large family uncommon
 * rather than impossible. The mean shifts by about 2%, which is well inside
 * what the fertility figure itself is worth.
 */
function familyWeights(mean: number, cap: number, least: number): number[] {
  const w: number[] = [];
  let pois = Math.exp(-mean); // Poisson P(0)
  const q = 1 / TAIL_MEAN;
  for (let k = 0; k <= cap; k++) {
    if (k > 0) pois = (pois * mean) / k;
    const tail = k === 0 ? 0 : q * (1 - q) ** (k - 1);
    if (k >= least) w[k] = (1 - TAIL_SHARE) * pois + TAIL_SHARE * tail;
  }
  return w;
}

export function createSiblingsStage(file: BodyFile) {
  const s: SiblingsFile = file.siblings;

  /** Cached per country and twin-ness, so outcomes keep their identity. */
  const cache = new Map<string, { value: Family; probability: number }[]>();

  const outcomesFor = (state: LifeState) => {
    const key = `${state.country?.iso3 ?? ""}|${state.twin ? "t" : ""}`;
    const hit = cache.get(key);
    if (hit) return hit;
    const tfr = (state.country && s.countries[state.country.iso3]) || s.global;
    // A twin's parents have at least two children.
    const least = state.twin ? 2 : 1;
    const w = familyWeights(tfr, s.cap, least);

    /*
     * You are not a family drawn at random, you are a child drawn at random, and
     * a family of six holds six children to a family of one's one. So each size
     * is weighted by how many children it holds. Birth order is then uniform
     * inside the family, which cancels the weight again: every (size, order)
     * pair in a family of k has the same chance, p(k) / Z.
     */
    let z = 0;
    for (let k = least; k <= s.cap; k++) z += k * (w[k] ?? 0);

    const out: { value: Family; probability: number }[] = [];
    for (let k = least; k <= s.cap; k++) {
      const p = (w[k] ?? 0) / z;
      if (p <= 0) continue;
      for (let order = 1; order <= k; order++) out.push({ value: { size: k, order }, probability: p });
    }
    cache.set(key, out);
    return out;
  };

  return defineStage<Family>({
    id: "siblings",
    chapter: "birth",
    key: "siblings",
    dependsOn: ["country", "twin"],
    outcomes: outcomesFor,
    describe: ({ value }, state) => {
      const sibs = value.size - 1;
      const place =
        value.size === 1
          ? "An only child"
          : value.order === 1
            ? "The eldest"
            : value.order === value.size
              ? "The youngest"
              : `${ordinal(value.order)} of ${value.size}`;
      const tfr = (state.country && s.countries[state.country.iso3]) || s.global;
      return {
        label: value.size === 1 ? "An only child" : `${place}, with ${sibs} sibling${sibs === 1 ? "" : "s"}`,
        short: value.size === 1 ? "Only child" : `${value.order} of ${value.size}`,
        info: `${s.info} ${
          state.country ? `Women in ${state.country.name}` : "Women worldwide"
        } have ${tfr.toFixed(1)} children on average. ${s.model}`,
        sources: [s.source],
        details: [
          {
            label: "Children",
            // Size and order both count children, and so does the note, so the
            // three numbers in the row can be read against each other.
            value: value.size === 1 ? "Just you" : `${value.size} · you're ${ordinal(value.order).toLowerCase()}`,
            note: `${tfr.toFixed(1)} typical`,
            marked: value.size >= 6,
          },
        ],
      };
    },
  });
}

function ordinal(n: number): string {
  const names = ["", "First", "Second", "Third", "Fourth", "Fifth", "Sixth", "Seventh", "Eighth", "Ninth", "Tenth"];
  return names[n] ?? `${n}th`;
}

// ---------------------------------------------------------------------------
// Who was there at the birth
// ---------------------------------------------------------------------------

export function createBirthSettingStage(file: BodyFile) {
  const b = file.birthSetting;
  const rateFor = (state: LifeState) => getStat(b.stat, state.country?.iso3);

  return defineStage<boolean>({
    id: "birthSetting",
    chapter: "birth",
    key: "birthSetting",
    // Not scored: being born without a midwife is a circumstance, not a prize.
    kind: "health",
    dependsOn: ["country"],
    outcomes: (state) => {
      const { rate } = rateFor(state);
      return [
        { value: true, probability: rate },
        { value: false, probability: 1 - rate },
      ];
    },
    describe: ({ value }, state) => {
      const { rate, scope, region } = rateFor(state);
      const where =
        scope === "country" ? `in ${state.country!.name}` : scope === "region" ? `in ${region}` : "worldwide";
      return {
        label: value
          ? "A doctor, nurse or midwife was there"
          : "No doctor, nurse or midwife was there",
        short: value ? "Attended" : "Unattended",
        info: `${(rate * 100).toFixed(0)}% of births ${where} have someone trained present. ${b.info}`,
        sources: [b.source],
        details: [
          {
            label: "At the birth",
            value: value ? "Midwife or doctor" : "Nobody trained",
            // Just the number: the column above it is headed "typical here".
            note: `${(rate * 100).toFixed(0)}%`,
            marked: !value,
          },
        ],
      };
    },
  });
}
