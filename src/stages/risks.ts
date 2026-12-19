import { getStat } from "../data/stat.ts";
import type { AgeBand, RiskId, RisksFile, RiskStat } from "../data/risk-types.ts";
import { defineStage } from "../engine/stage.ts";
import type { CardLine, LifeState } from "../engine/types.ts";

/**
 * Hyper-realistic mode: the mother's age, and the risks a pregnancy and a small
 * child actually face. Every risk here is a `loss` stage — shown plainly, never
 * scored, never given a banner, a sound or a rarity colour. A loss that ends the
 * life stops the run, so nothing after it rolls.
 *
 * The player can switch two groups off before entering the mode (see
 * `RiskOptions`); switched off, a stage keeps its place in the order but always
 * comes out the safe way, so seeds still line up between players.
 */
export interface RiskOptions {
  /** Include miscarriage. */
  pregnancyLoss: boolean;
  /** Include stillbirth, and death in the first month or before age five. */
  childDeath: boolean;
}

export const ALL_RISKS: RiskOptions = { pregnancyLoss: true, childDeath: true };

function riskById(file: RisksFile, id: RiskId): RiskStat {
  const r = file.risks.find((x) => x.id === id);
  if (!r) throw new Error(`risks.json has no "${id}"`);
  return r;
}

/** The rate for this country, and a phrase saying where the figure comes from. */
function rateFor(risk: RiskStat, state: LifeState) {
  const { rate, scope, region } = getStat(risk.stat, state.country?.iso3);
  const where =
    scope === "country"
      ? `in ${state.country!.name}`
      : scope === "region"
        ? `in ${region} (regional average)`
        : "worldwide";
  return { rate, where };
}

/**
 * One row on the Survival card. The label names the risk, the value says whether it
 * happened, and the note is the chance of it in this country — so every row reads
 * the same way down the card, as on the Health card.
 */
function riskRow(label: string, happened: boolean, rate: number, included = true): CardLine[] {
  if (!included) return [{ label, value: "Left out", note: "" }];
  return [{ label, value: happened ? "Yes" : "No", note: chance(rate), marked: happened }];
}

/** "1 in 140" / "2.4%", whichever reads better at that size. */
function chance(p: number): string {
  if (p <= 0) return "almost never";
  if (p >= 0.02) return `${(p * 100).toFixed(1)}%`;
  return `1 in ${Math.round(1 / p).toLocaleString("en")}`;
}

// ---------------------------------------------------------------------------
// The mother's age
// ---------------------------------------------------------------------------

/** How old your mother is when you are born. Scored: it is a neutral fact. */
export function createMotherAgeStage(file: RisksFile) {
  const { bands, countries, global } = file.motherAge;
  return defineStage<AgeBand>({
    id: "motherAge",
    chapter: "birth",
    key: "motherAge",
    dependsOn: ["country"],
    outcomes: (state) => {
      const shares = (state.country && countries[state.country.iso3]) || global;
      return bands.map((value, i) => ({ value, probability: shares[i] ?? 0 })).filter((o) => o.probability > 0);
    },
    describe: ({ value, probability }, state) => ({
      label: `Mother is ${value.label}`,
      short: value.label,
      info: `${(probability * 100).toFixed(0)}% of babies ${
        state.country ? `in ${state.country.name}` : "worldwide"
      } are born to a mother ${value.label}. The mother's age shapes some of what follows, including the chance of Down syndrome.`,
      sources: [file.motherAgeSource],
    }),
  });
}

// ---------------------------------------------------------------------------
// Losses
// ---------------------------------------------------------------------------

/** Miscarriage: the pregnancy ends before the baby could survive outside the womb. */
export function createPregnancyLossStage(file: RisksFile, opts: RiskOptions) {
  const { rate, info, source } = file.pregnancyLoss;
  const p = opts.pregnancyLoss ? rate : 0;
  return defineStage<boolean>({
    id: "pregnancyLoss",
    chapter: "birth",
    key: "pregnancyLoss",
    kind: "loss",
    dependsOn: [],
    outcomes: () => [
      { value: false, probability: 1 - p },
      { value: true, probability: p },
    ],
    endsRun: ({ value }) => value,
    describe: ({ value }) => ({
      ...(value
        ? {
            label: "This pregnancy ended in miscarriage",
            short: "Miscarriage",
            info: `About ${chance(rate)} of recognised pregnancies end this way. ${info}`,
            sources: [source],
          }
        : { label: "The pregnancy continues", short: "Continues" }),
      details: riskRow("Miscarriage", value, rate, opts.pregnancyLoss),
    }),
  });
}

/** Born before 37 weeks. Not a loss: it is shown plainly and raises the newborn risk. */
export function createPretermStage(file: RisksFile) {
  const risk = riskById(file, "preterm");
  return defineStage<boolean>({
    id: "preterm",
    chapter: "birth",
    key: "preterm",
    kind: "health",
    dependsOn: ["country"],
    outcomes: (state) => {
      const { rate } = rateFor(risk, state);
      return [
        { value: false, probability: 1 - rate },
        { value: true, probability: rate },
      ];
    },
    describe: ({ value }, state) => {
      const { rate, where } = rateFor(risk, state);
      return {
        ...(value
          ? {
              label: "Born early (before 37 weeks)",
              short: "Born early",
              info: `About ${chance(rate)} of babies ${where} are born before 37 weeks. ${risk.info}`,
              sources: [risk.source],
            }
          : { label: "Born at full term", short: "Full term" }),
        details: riskRow("Born early", value, rate),
      };
    },
  });
}

/** A baby who dies before or during birth, from 28 weeks. */
export function createStillbirthStage(file: RisksFile, opts: RiskOptions) {
  const risk = riskById(file, "stillbirth");
  const at = (state: LifeState) => (opts.childDeath ? rateFor(risk, state).rate : 0);
  return defineStage<boolean>({
    id: "stillbirth",
    chapter: "birth",
    key: "stillbirth",
    kind: "loss",
    dependsOn: ["country"],
    outcomes: (state) => {
      const rate = at(state);
      return [
        { value: false, probability: 1 - rate },
        { value: true, probability: rate },
      ];
    },
    endsRun: ({ value }) => value,
    describe: ({ value }, state) => {
      const { rate, where } = rateFor(risk, state);
      return {
        ...(value
          ? {
              label: "Stillborn",
              short: "Stillbirth",
              info: `About ${chance(rate)} of births ${where} are stillbirths. ${risk.info}`,
              sources: [risk.source],
            }
          : { label: "Born alive", short: "Born alive" }),
        details: riskRow("Stillbirth", value, rate, opts.childDeath),
      };
    },
  });
}

/** Whether the mother survives the pregnancy and birth. This never ends your run. */
export function createMotherSurvivesStage(file: RisksFile) {
  const risk = riskById(file, "maternalDeath");
  return defineStage<boolean>({
    id: "motherSurvives",
    chapter: "birth",
    key: "motherSurvives",
    kind: "loss",
    dependsOn: ["country"],
    outcomes: (state) => {
      const { rate } = rateFor(risk, state);
      return [
        { value: true, probability: 1 - rate },
        { value: false, probability: rate },
      ];
    },
    describe: ({ value }, state) => {
      const { rate, where } = rateFor(risk, state);
      return {
        ...(value
          ? { label: "Your mother comes through the birth", short: "Mother survives" }
          : {
              label: "Your mother does not survive the birth",
              short: "Mother dies",
              info: `About ${chance(rate)} of births ${where} cost the mother her life. ${risk.info}`,
              sources: [risk.source],
            }),
        details: riskRow("Mother dies", !value, rate),
      };
    },
  });
}

/**
 * The first 28 days. Being born early multiplies the risk; the country's published
 * rate already mixes preterm and term babies, so the two sides are scaled to leave
 * that overall rate unchanged.
 */
export function createNewbornStage(file: RisksFile, opts: RiskOptions) {
  const risk = riskById(file, "neonatalDeath");
  const preterm = riskById(file, "preterm");
  const mult = file.modifiers.pretermNeonatal;

  const rateAt = (state: LifeState) => {
    const base = rateFor(risk, state).rate;
    const share = rateFor(preterm, state).rate;
    // base = share·(m·x) + (1−share)·x  →  x = base / (1 + share·(m−1))
    const term = base / (1 + share * (mult - 1));
    return state.preterm ? Math.min(1, term * mult) : term;
  };

  return defineStage<boolean>({
    id: "newborn",
    chapter: "birth",
    key: "newborn",
    kind: "loss",
    dependsOn: ["country", "preterm"],
    outcomes: (state) => {
      const rate = opts.childDeath ? rateAt(state) : 0;
      return [
        { value: true, probability: 1 - rate },
        { value: false, probability: rate },
      ];
    },
    endsRun: ({ value }) => !value,
    describe: ({ value }, state) => {
      const rate = rateAt(state);
      const { where } = rateFor(risk, state);
      const early = state.preterm ? ` Being born early multiplies that risk about ${mult}-fold.` : "";
      return {
        ...(value
          ? { label: "You live through your first month", short: "First month" }
          : {
              label: "This life ended in its first month",
              short: "Died at under a month",
              info: `About ${chance(rate)} of babies ${where} die in their first 28 days.${early} ${risk.info}`,
              sources: [risk.source],
            }),
        details: riskRow("Death in month 1", !value, rate, opts.childDeath),
      };
    },
  });
}

/** Reaching a fifth birthday, given you survived the first month. */
export function createAgeFiveStage(file: RisksFile, opts: RiskOptions) {
  const risk = riskById(file, "underFive");
  const neonatal = riskById(file, "neonatalDeath");

  // The under-5 rate counts the first month too, which this life has already passed.
  const rateAt = (state: LifeState) => {
    const under5 = rateFor(risk, state).rate;
    const first = rateFor(neonatal, state).rate;
    if (first >= 1) return 0;
    return Math.max(0, (under5 - first) / (1 - first));
  };

  return defineStage<boolean>({
    id: "ageFive",
    chapter: "life",
    key: "ageFive",
    kind: "loss",
    dependsOn: ["country"],
    outcomes: (state) => {
      const rate = opts.childDeath ? rateAt(state) : 0;
      return [
        { value: true, probability: 1 - rate },
        { value: false, probability: rate },
      ];
    },
    endsRun: ({ value }) => !value,
    describe: ({ value }, state) => {
      const rate = rateAt(state);
      const { where } = rateFor(risk, state);
      return {
        ...(value
          ? { label: "You reach your fifth birthday", short: "Reached age 5" }
          : {
              label: "This life ended before its fifth birthday",
              short: "Died before age 5",
              info: `Of babies ${where} who live through their first month, about ${chance(rate)} die before turning five. ${risk.info}`,
              sources: [risk.source],
            }),
        details: riskRow("Death before 5", !value, rate, opts.childDeath),
      };
    },
  });
}
