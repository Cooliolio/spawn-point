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
  /** Short name for the card header and the hand's tabs. */
  name: string;
  /** Results of these stages go on this card instead of the life card. */
  stageIds: string[];
  /** The big line under the art. */
  title(results: StageOutcome[], life: Life): string;
  sub(results: StageOutcome[], life: Life): string;
  art(): SVGSVGElement;
  /** Small print in the footer. */
  footer: string;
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
  sub: (_results, life) =>
    life.state.country ? `At birth · rates for ${life.state.country.name} where known` : "At birth · worldwide rates",
  art: healthArt,
  footer: "Health is never part of the rarity score",
  columns: ["Checked at birth", "You", "How common here"],
};

export const COMPANIONS: CompanionSpec[] = [HEALTH];

/** Stages whose results live on a companion card, not the life card. */
export const COMPANION_STAGES = new Set(COMPANIONS.flatMap((c) => c.stageIds));

export interface CompanionOptions {
  /** Deal the health card. The player can turn it off. */
  healthCard?: boolean;
}

/** The companion cards this life gets, in order, each with its results. */
export function companionsFor(life: Life, opts: CompanionOptions = {}): { spec: CompanionSpec; results: StageOutcome[] }[] {
  return COMPANIONS.filter((c) => c.id !== "health" || opts.healthCard !== false)
    .map((spec) => ({ spec, results: life.results.filter((r) => spec.stageIds.includes(r.stageId)) }))
    .filter((c) => c.results.length > 0);
}

function lines(results: StageOutcome[]): CardLine[] {
  return results.flatMap((r) => r.details ?? [{ label: r.stageId, value: r.short ?? r.label }]);
}

/** A companion card: the same shape as the life card, in calm colours, without a back. */
export function buildCompanionCard(spec: CompanionSpec, results: StageOutcome[], life: Life): LifeCard {
  const header = h("div", "card-header", undefined, h("span", "card-tier", spec.name), h("span", "card-no", "Not scored"));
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
