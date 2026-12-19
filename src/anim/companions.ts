import type { Life, StageOutcome } from "../engine/pipeline.ts";
import type { CardLine } from "../engine/types.ts";
import { h, svg } from "./dom.ts";
import { cardFrame, type LifeCard } from "./lifecard.ts";

/**
 * Companion cards sit beside the life card in the hand. Each one collects the
 * results of a few stages (health now; body, circumstances or family later),
 * so the life card keeps room for where, who and when, and the rarity score.
 * Companion cards are never scored and never get tier colours or effects.
 */
export interface CompanionSpec {
  id: string;
  /** Name for the card header. */
  name: string;
  /** One word for the hand's tabs, where a long name is cut off. Defaults to name. */
  tab?: string;
  /** Results of these stages go on this card instead of the life card. */
  stageIds: string[];
  /** The big line under the art. */
  title(results: StageOutcome[], life: Life): string;
  sub(results: StageOutcome[], life: Life): string;
  art(): SVGSVGElement;
  /** Small print in the footer. */
  footer: string;
  /**
   * The note in the top right. Most companion cards hold things that are never
   * scored, which is the point of them, so that is the default — but the body
   * card is mostly ordinary rolls and would be lying if it said so.
   */
  badge?: string;
  /** A header row naming the three columns, so the numbers on the right are clear. */
  columns?: [string, string, string];
}

/** A calm pulse line over faint rings. No red, nothing alarming. */
function healthArt(): SVGSVGElement {
  const root = svg("svg", { viewBox: "0 0 200 100", class: "card-art", preserveAspectRatio: "xMidYMid slice" });
  const rings = svg("g", { class: "comp-rings" });
  for (let r = 12; r <= 96; r += 12) rings.append(svg("circle", { cx: 100, cy: 50, r }));
  root.append(
    rings,
    svg("path", { class: "comp-pulse", d: "M0 52 H72 l7 -16 l10 32 l9 -40 l8 26 l5 -2 H200" }),
    svg("circle", { class: "comp-dot", cx: 100, cy: 50, r: 3.2 }),
  );
  return root;
}

const HEALTH: CompanionSpec = {
  id: "health",
  name: "Health",
  stageIds: ["health", "colourVision"],
  title: (results) => {
    const health = results.find((r) => r.stageId === "health");
    const found = health && (health.value as unknown[]).length > 0;
    return found ? (health.short ?? health.label) : "No conditions found";
  },
  sub: (_results, life) => (life.state.country ? `At birth · ${life.state.country.name} rates` : "At birth · world rates"),
  art: healthArt,
  footer: "Health is never part of the rarity score",
  columns: ["Checked at birth", "You", "How common here"],
};

/**
 * A double helix lying on its side, over faint rings: the same calm family as the
 * health art. Both strands are sampled from the same sine, half a turn apart, so
 * they cross where a real helix does instead of making an X.
 */
function traitsArt(): SVGSVGElement {
  const root = svg("svg", { viewBox: "0 0 200 100", class: "card-art", preserveAspectRatio: "xMidYMid slice" });
  const rings = svg("g", { class: "comp-rings" });
  for (let r = 12; r <= 96; r += 12) rings.append(svg("circle", { cx: 100, cy: 50, r }));

  const X0 = 28;
  const X1 = 172;
  const TURNS = 2;
  const AMP = 22;
  const at = (t: number, phase: number) => ({
    x: X0 + t * (X1 - X0),
    y: 50 + AMP * Math.sin(2 * Math.PI * TURNS * t + phase),
  });
  const strand = (phase: number) => {
    const pts: string[] = [];
    for (let i = 0; i <= 60; i++) {
      const p = at(i / 60, phase);
      pts.push(`${i === 0 ? "M" : "L"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`);
    }
    return svg("path", { d: pts.join(" ") });
  };

  const helix = svg("g", { class: "comp-helix" });
  helix.append(strand(0), strand(Math.PI));
  // Rungs between the strands, shortest where the two cross.
  for (let i = 1; i < 12; i++) {
    const t = i / 12;
    const a = at(t, 0);
    const b = at(t, Math.PI);
    helix.append(svg("line", { class: "comp-rung", x1: a.x, y1: a.y, x2: b.x, y2: b.y }));
  }
  root.append(rings, helix);
  return root;
}

const TRAITS: CompanionSpec = {
  id: "traits",
  name: "Traits",
  stageIds: ["traits"],
  title: (results) => {
    const traits = results.find((r) => r.stageId === "traits");
    const found = traits && (traits.value as unknown[]).length > 0;
    return found ? (traits.short ?? traits.label) : "None of these";
  },
  sub: (_results, life) => (life.state.country ? `Born with · ${life.state.country.name} rates` : "Born with · world rates"),
  art: traitsArt,
  footer: "✓ solid · ~ estimate · ? rough guess · never scored",
  columns: ["Trait", "You", "How common here"],
};

/**
 * A path through four gates: the risks a pregnancy and a child come through, in
 * order. The same faint rings as the other two, so the hand reads as one set.
 */
function survivalArt(): SVGSVGElement {
  const root = svg("svg", { viewBox: "0 0 200 100", class: "card-art", preserveAspectRatio: "xMidYMid slice" });
  const rings = svg("g", { class: "comp-rings" });
  for (let r = 12; r <= 96; r += 12) rings.append(svg("circle", { cx: 100, cy: 50, r }));

  const X0 = 26;
  const X1 = 174;
  const path = svg("g", { class: "comp-path" });
  path.append(svg("line", { class: "comp-track", x1: X0, y1: 50, x2: X1, y2: 50 }));
  // Four gates, evenly spaced: the pregnancy, the birth, the first month, age five.
  for (let i = 0; i < 4; i++) {
    const x = X0 + ((i + 0.5) / 4) * (X1 - X0);
    path.append(svg("line", { class: "comp-gate", x1: x, y1: 32, x2: x, y2: 68 }));
  }
  path.append(
    svg("circle", { class: "comp-start", cx: X0, cy: 50, r: 2.6 }),
    svg("circle", { class: "comp-dot", cx: X1, cy: 50, r: 3.6 }),
  );
  root.append(rings, path);
  return root;
}

/** The gates a child has to come through; the others on the card are not deaths. */
const SURVIVAL_GATES = ["pregnancyLoss", "stillbirth", "newborn", "ageFive"];

const SURVIVAL: CompanionSpec = {
  id: "survival",
  name: "Survival",
  stageIds: ["pregnancyLoss", "preterm", "stillbirth", "motherSurvives", "newborn", "ageFive"],
  title: (results) => {
    // Each gate's safe outcome carries the country's own chance of passing it, so
    // multiplying them gives the chance a pregnancy here reaches a fifth birthday.
    const through = results
      .filter((r) => SURVIVAL_GATES.includes(r.stageId))
      .reduce((p, r) => p * r.probability, 1);
    if (through >= 0.9995) return "Came through all of it";
    // Below about 1 in 20 the percentage stops being the clearer way to say it.
    const lost = 1 - through;
    return lost < 0.05
      ? `${(through * 100).toFixed(1)}% get this far`
      : `${Math.round(through * 100)} in 100 get this far`;
  },
  sub: (results, life) => {
    const where = life.state.country ? life.state.country.name : "worldwide";
    const off = results.some((r) => r.details?.some((l) => l.value === "Left out"));
    return off ? `${where} · some risks left out` : `${where} · pregnancy to age five`;
  },
  art: survivalArt,
  footer: "What this life came through · never part of the rarity score",
  // "Chance", not "Chance here": most rows are the country's rate, but a baby born
  // early carries its own higher risk in the first month.
  columns: ["Risk", "Happened", "Chance"],
};

/**
 * A figure against a measuring line: the card is mostly about the body, and a
 * growth chart is the plainest way to say so without drawing a person.
 */
function bodyArt(): SVGSVGElement {
  const root = svg("svg", { viewBox: "0 0 200 100", class: "card-art", preserveAspectRatio: "xMidYMid slice" });
  const rings = svg("g", { class: "comp-rings" });
  for (let r = 12; r <= 96; r += 12) rings.append(svg("circle", { cx: 100, cy: 50, r }));

  const chart = svg("g", { class: "comp-chart" });
  const x = 72;
  chart.append(svg("line", { class: "comp-rule", x1: x, y1: 14, x2: x, y2: 86 }));
  // Ticks down the rule, longer every fifth one.
  for (let i = 0; i <= 12; i++) {
    const y = 14 + i * 6;
    chart.append(svg("line", { class: "comp-tick", x1: x, y1: y, x2: x + (i % 5 === 0 ? 10 : 5), y2: y }));
  }
  // A head and shoulders beside it, standing against the rule.
  chart.append(
    svg("circle", { class: "comp-figure", cx: 116, cy: 36, r: 8 }),
    svg("path", { class: "comp-figure is-body", d: "M100 86 Q100 52 116 52 Q132 52 132 86" }),
    svg("line", { class: "comp-level", x1: 58, y1: 26, x2: 140, y2: 26 }),
  );
  root.append(rings, chart);
  return root;
}

const BODY: CompanionSpec = {
  id: "body",
  name: "Body & family",
  tab: "Body",
  stageIds: ["birthSetting", "siblings", "handedness", "height"],
  title: (results) => {
    const height = results.find((r) => r.stageId === "height");
    if (height) return height.short ?? height.label;
    const hand = results.find((r) => r.stageId === "handedness");
    return hand ? (hand.label as string) : "Body and family";
  },
  sub: (_results, life) => (life.state.country ? `Grown up · ${life.state.country.name}` : "Grown up · worldwide"),
  art: bodyArt,
  badge: "Scored",
  footer: "Height and the number of children are modelled · who was at the birth is never scored",
  columns: ["", "You", "Typical here"],
};

export const COMPANIONS: CompanionSpec[] = [BODY, SURVIVAL, HEALTH, TRAITS];

/** Stages whose results live on a companion card, not the life card. */
export const COMPANION_STAGES = new Set(COMPANIONS.flatMap((c) => c.stageIds));

export interface CompanionOptions {
  /** Deal the companion cards beside the life card. The player can turn them off. */
  extraCards?: boolean;
}

/** The companion cards this life gets, in order, each with its results. */
export function companionsFor(life: Life, opts: CompanionOptions = {}): { spec: CompanionSpec; results: StageOutcome[] }[] {
  return (opts.extraCards === false ? [] : COMPANIONS)
    .map((spec) => ({ spec, results: life.results.filter((r) => spec.stageIds.includes(r.stageId)) }))
    .filter((c) => c.results.length > 0);
}

function lines(results: StageOutcome[]): CardLine[] {
  return results.flatMap((r) => r.details ?? [{ label: r.stageId, value: r.short ?? r.label }]);
}

/** A companion card: the same shape as the life card, in calm colours, without a back. */
export function buildCompanionCard(spec: CompanionSpec, results: StageOutcome[], life: Life): LifeCard {
  const header = h("div", "card-header", undefined, h("span", "card-tier", spec.name), h("span", "card-no", spec.badge ?? "Not scored"));
  const art = h("div", "card-art-wrap", undefined, spec.art());
  const title = h(
    "div",
    "card-title",
    undefined,
    h("div", "card-name", spec.title(results, life)),
    h("div", "card-sub", spec.sub(results, life)),
  );
  const head = spec.columns
    ? [h("li", "comp-head", undefined, ...spec.columns.map((c) => h("span", "", c)))]
    : [];
  const rows = h(
    "ul",
    "card-rows comp-rows",
    undefined,
    ...head,
    ...lines(results).map((l) => {
      const li = h("li", l.marked ? "marked" : "", undefined, h("span", "k", l.label), h("span", "v", l.value), h("span", "p", l.note ?? ""));
      li.title = `${l.label}: ${l.value}${l.note ? ` (${l.note})` : ""}`;
      return li;
    }),
  );
  const footer = h("div", "card-footer comp-footer", undefined, h("div", "card-label", spec.footer));
  const front = h("div", "card-face card-front", undefined, header, art, title, rows, footer, h("div", "grain"), cardFrame(), h("div", "glare"));
  const inner = h("div", "card-inner", undefined, front);
  const glow = h("div", "card-glow");
  const tilt = h("div", "card-tilt", undefined, glow, inner);
  const el = h("div", `life-card card-companion companion-${spec.id}`, undefined, tilt);
  return { el, tilt, inner, front, glow, scoreEl: h("span", "") };
}
