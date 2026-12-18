import { css, html, LitElement, nothing, type PropertyValues } from "lit";

import { attachTilt, buildLifeCard } from "../anim/lifecard.ts";
import { cardStyles, frameFitStyles, frameStyles } from "../anim/styles.ts";
import { worldBirths, yearSlot } from "../data/history.ts";
import { fetchFromPublic, loadHistory } from "../data/load.ts";
import type { Country, GameData, HistoryFile, Variation, WealthClassId } from "../data/types.ts";
import { evaluatePicks, ImpossiblePick, type Evaluation, type Picks } from "../engine/evaluate.ts";
import type { Life } from "../engine/pipeline.ts";
import { formatChance, formatOneIn, formatScore } from "../engine/rarity.ts";
import { tierFor, type ModeTiers, type Tier } from "../engine/tiers.ts";
import type { Birthday, Stage } from "../engine/types.ts";
import { modeById, stagesForMode } from "../modes.ts";
import { prefersReducedMotion } from "../settings.ts";
import { formatBirthday } from "../stages/birthday.ts";
import { createStages } from "../stages/index.ts";
import { formatDollars, formatRange } from "../stages/wealth.ts";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const isLeapYear = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const daysIn = (month: number, year?: number) =>
  month === 2 ? (year === undefined || isLeapYear(year) ? 29 : 28) : [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];

/** The player's answers. Undefined = left out. */
interface Answers {
  year?: number;
  country?: string; // iso3
  sex?: "male" | "female";
  variation?: string; // "typical" or a condition id
  twin?: boolean;
  month?: number;
  day?: number;
  wealth?: WealthClassId;
}
type Field = "year" | "country" | "sex" | "variation" | "twin" | "birthday" | "wealth";

const FIELD_LABEL: Record<Field, string> = {
  year: "Birth year",
  country: "Country",
  sex: "Sex",
  variation: "Variation",
  twin: "Twin",
  birthday: "Birthday",
  wealth: "Wealth",
};
/** Field → stage id (the birth year isn't a stage: it changes the other stages' data). */
const FIELD_STAGE: Partial<Record<Field, string>> = {
  country: "country",
  sex: "sex",
  variation: "variation",
  twin: "twins",
  birthday: "birthday",
  wealth: "wealth",
};

/** Two significant figures, with separators: 3,200 · 41,000 · 1.2 million. */
function roughCount(n: number): string {
  if (n >= 1e6) return `${(n / 1e6).toPrecision(2)} million`;
  const r = Number(n.toPrecision(2));
  return r.toLocaleString("en");
}

/**
 * "How rare am I?": the player picks their own answers, every field optional, and
 * gets the same odds the game uses. Nothing leaves the browser; a share link holds
 * only the fields the player ticks.
 */
export class RarityCalculator extends LitElement {
  static properties = {
    data: { attribute: false },
    thresholds: { attribute: false },
    params: { attribute: false },
    answers: { state: true },
    hiddenFields: { state: true },
    history: { state: true },
    error: { state: true },
    shareStatus: { state: true },
  };

  data!: GameData;
  thresholds: ModeTiers["thresholds"] | null = null;
  /** The URL hash parameters: a shared result if it has answer fields. */
  params: URLSearchParams = new URLSearchParams();

  answers: Answers = {};
  /** Fields left off the share link. */
  hiddenFields = new Set<Field>();
  history: HistoryFile | null = null;
  error: string | null = null;
  shareStatus: string | null = null;

  private stages: Stage[] = [];

  connectedCallback() {
    super.connectedCallback();
    void this.loadHistory();
  }

  private async loadHistory() {
    try {
      this.history = await loadHistory(fetchFromPublic());
      this.stages = stagesForMode(modeById("calculator")!, createStages({ ...this.data, history: this.history }));
    } catch (err) {
      this.error = String(err);
    }
  }

  protected willUpdate(changed: PropertyValues<this>) {
    if (changed.has("data") && this.data && !this.stages.length) {
      // Usable before history arrives: no birth-year data yet.
      this.stages = stagesForMode(modeById("calculator")!, createStages(this.data));
    }
  }

  // ---- Answers ---------------------------------------------------------------

  private get countries(): Country[] {
    return [...this.data.countries.countries].sort((a, b) => a.name.localeCompare(b.name));
  }

  private countryByIso(iso3?: string) {
    return iso3 ? this.data.countries.countries.find((c) => c.iso3 === iso3) : undefined;
  }

  private variationById(id?: string): Variation | null | undefined {
    if (id === undefined) return undefined;
    if (id === "typical") return null;
    return this.data.variations.conditions.find((v) => v.id === id);
  }

  /** Which fields have an answer. */
  private filled(a: Answers): Field[] {
    const f: Field[] = [];
    if (a.year !== undefined) f.push("year");
    if (a.country) f.push("country");
    if (a.sex) f.push("sex");
    if (a.variation !== undefined) f.push("variation");
    if (a.twin !== undefined) f.push("twin");
    if (a.month && a.day) f.push("birthday");
    if (a.wealth) f.push("wealth");
    return f;
  }

  private picksFor(a: Answers): Picks {
    const picks: Picks = { sperm: "won" };
    const country = this.countryByIso(a.country);
    if (country) picks.country = country;
    if (a.sex) picks.sex = a.sex;
    const v = this.variationById(a.variation);
    if (v !== undefined) picks.variation = v;
    if (a.twin !== undefined) picks.twins = a.twin;
    if (a.month && a.day) picks.birthday = { month: a.month, day: a.day } satisfies Birthday;
    if (a.wealth) picks.wealth = this.data.wealth.classes.find((c) => c.id === a.wealth);
    return picks;
  }

  private evaluate(a: Answers): Evaluation | { impossible: string } {
    try {
      return evaluatePicks(this.stages, this.picksFor(a), a.year !== undefined ? { birthYear: a.year } : {});
    } catch (err) {
      if (err instanceof ImpossiblePick) return { impossible: err.stageId };
      throw err;
    }
  }

  private set(patch: Partial<Answers>) {
    const next = { ...this.answers, ...patch };
    // Keep the birthday valid: Feb 29 needs a leap year, and months have different lengths.
    if (next.month && next.day && next.day > daysIn(next.month, next.year)) next.day = undefined;
    // A variation that doesn't match the sex is cleared.
    const v = this.variationById(next.variation);
    if (v && next.sex && v.sex !== "both" && v.sex !== next.sex) next.variation = undefined;
    this.answers = next;
  }

  // ---- Shared links ------------------------------------------------------------

  /** Answers from a shared link, ignoring anything unknown. */
  private sharedAnswers(): { answers: Answers; score: number | null; hiddenCount: number } | null {
    const p = this.params;
    const keys = ["y", "c", "s", "v", "t", "b", "w"];
    if (!keys.some((k) => p.has(k))) return null;
    const a: Answers = {};
    const y = Number(p.get("y"));
    if (p.has("y") && Number.isInteger(y) && y > 1800 && y < 2200) a.year = y;
    if (this.countryByIso(p.get("c")?.toUpperCase())) a.country = p.get("c")!.toUpperCase();
    if (p.get("s") === "m") a.sex = "male";
    if (p.get("s") === "f") a.sex = "female";
    if (p.has("v") && this.variationById(p.get("v")!) !== undefined) a.variation = p.get("v")!;
    if (p.get("t") === "1") a.twin = true;
    if (p.get("t") === "0") a.twin = false;
    const [m, d] = (p.get("b") ?? "").split("-").map(Number);
    if (m >= 1 && m <= 12 && d >= 1 && d <= daysIn(m, a.year)) [a.month, a.day] = [m, d];
    if (this.data.wealth.classes.some((c) => c.id === p.get("w"))) a.wealth = p.get("w") as WealthClassId;
    const r = Number(p.get("r"));
    const n = Number(p.get("n"));
    return {
      answers: a,
      score: p.has("r") && Number.isFinite(r) && r > 0 && r < 100 ? r : null,
      hiddenCount: Number.isInteger(n) && n > 0 && n < 10 ? n : 0,
    };
  }

  private shareUrl(ev: Evaluation): string {
    const a = this.answers;
    const show = (f: Field) => this.filled(a).includes(f) && !this.hiddenFields.has(f);
    const p = new URLSearchParams({ mode: "calculator" });
    if (show("year")) p.set("y", String(a.year));
    if (show("country")) p.set("c", a.country!);
    if (show("sex")) p.set("s", a.sex === "male" ? "m" : "f");
    if (show("variation")) p.set("v", a.variation!);
    if (show("twin")) p.set("t", a.twin ? "1" : "0");
    if (show("birthday")) p.set("b", `${a.month}-${a.day}`);
    if (show("wealth")) p.set("w", a.wealth!);
    const hiddenCount = this.filled(a).filter((f) => this.hiddenFields.has(f)).length;
    if (hiddenCount) {
      // Hidden answers still count: the link carries the total score, not the answers.
      p.set("r", (-ev.log10Odds).toFixed(3));
      p.set("n", String(hiddenCount));
    }
    return `${location.origin}${location.pathname}#${p.toString()}`;
  }

  private async copyLink(ev: Evaluation) {
    const url = this.shareUrl(ev);
    try {
      await navigator.clipboard.writeText(url);
      this.flash("Link copied ✓");
    } catch {
      this.flash(url);
    }
  }

  private flash(s: string) {
    this.shareStatus = s;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => (this.shareStatus = null), 3000);
  }
  private timer: ReturnType<typeof setTimeout> | undefined;

  private startOwn() {
    // The app hears the hash change and hands down the new (empty) params.
    location.hash = "mode=calculator";
  }

  // ---- Rendering ----------------------------------------------------------------

  private tierOf(log10Odds: number): Tier | null {
    return this.thresholds ? tierFor(log10Odds, this.thresholds) : null;
  }

  /** Builds the (static) life card into the given container. */
  private card(ev: Evaluation, log10Odds: number, footnote: string | undefined, no: string) {
    const life: Life = { seed: `calc-${no}`, state: ev.state, results: ev.results, log10Odds };
    const card = buildLifeCard(life, this.tierOf(log10Odds), { cardNo: no, note: footnote });
    attachTilt(card, prefersReducedMotion());
    return card.el;
  }

  render() {
    if (!this.data) return nothing;
    const shared = this.sharedAnswers();
    return shared ? this.renderShared(shared) : this.renderOwn();
  }

  private renderShared(s: NonNullable<ReturnType<RarityCalculator["sharedAnswers"]>>) {
    const ev = this.evaluate(s.answers);
    if ("impossible" in ev) return html`<p>This shared result doesn't add up.</p>`;
    // Hidden traits can only make a life rarer: a score below the visible traits' own is ignored.
    const log10Odds = s.hiddenCount && s.score !== null && -s.score <= ev.log10Odds + 1e-9 ? -s.score : ev.log10Odds;
    const note = s.hiddenCount ? `${s.hiddenCount} more ${s.hiddenCount === 1 ? "trait" : "traits"} kept private` : undefined;
    return html`
      <div class="calc-shared">
        <p class="lead">Someone shared how rare their life is.</p>
        <div class="card-slot">${this.card(ev, log10Odds, note, s.answers.year ? String(s.answers.year) : "shared")}</div>
        <p class="muted small">
          ${s.hiddenCount ? "The score includes traits they kept private, so it can't be checked here." : nothing}
        </p>
        <button class="primary" @click=${this.startOwn}>How rare are you?</button>
      </div>
    `;
  }

  private renderOwn() {
    const a = this.answers;
    const ev = this.evaluate(a);
    return html`
      <p class="privacy">🔒 Everything stays in your browser. Nothing you enter is sent anywhere or saved.</p>
      <div class="calc">
        <form class="calc-form" @submit=${(e: Event) => e.preventDefault()}>
          ${this.renderFields()} ${"impossible" in ev ? nothing : this.renderMini(ev)}
        </form>
        <div class="calc-result">
          ${"impossible" in ev ? html`<p class="warn">That combination isn't possible: check ${ev.impossible}.</p>` : this.renderResult(ev)}
        </div>
      </div>
    `;
  }

  private renderFields() {
    const a = this.answers;
    const h = this.history;
    const country = this.countryByIso(a.country);
    const conds = this.data.variations.conditions.filter((v) => !a.sex || v.sex === "both" || v.sex === a.sex);
    const days = a.month ? daysIn(a.month, a.year) : 31;
    const leapNote = a.month === 2 && a.year !== undefined && !isLeapYear(a.year) ? html`<small>${a.year} had no 29 February.</small>` : nothing;
    const yearNote =
      a.year !== undefined && h && yearSlot(h, a.year).clamped
        ? html`<small>Data covers ${h.from}–${h.to}: using ${yearSlot(h, a.year).year}.</small>`
        : nothing;
    const skip = (f: keyof Answers | "birthday") =>
      html`<button type="button" class="skip" @click=${() => this.set(f === "birthday" ? { month: undefined, day: undefined } : { [f]: undefined })}>
        Leave out
      </button>`;

    return html`
      <label class="field">
        <span>Birth year ${a.year !== undefined ? skip("year") : nothing}</span>
        <input
          type="number"
          inputmode="numeric"
          placeholder="e.g. 1994"
          min="1900"
          max="2030"
          .value=${a.year !== undefined ? String(a.year) : ""}
          @change=${(e: Event) => {
            const v = Number((e.target as HTMLInputElement).value);
            this.set({ year: (e.target as HTMLInputElement).value && Number.isInteger(v) ? v : undefined });
          }}
        />
        <small>Changes the country shares and sex ratio to that year's.${h ? "" : " (Loading year data…)"}</small>
        ${yearNote}
      </label>

      <label class="field">
        <span>Country of birth ${a.country ? skip("country") : nothing}</span>
        <input
          list="countries"
          placeholder="Start typing…"
          .value=${country?.name ?? ""}
          @change=${(e: Event) => {
            const q = (e.target as HTMLInputElement).value.trim().toLowerCase();
            const c = this.data.countries.countries.find((x) => x.name.toLowerCase() === q || x.iso3.toLowerCase() === q);
            this.set({ country: c?.iso3 });
            if (!c && q) (e.target as HTMLInputElement).value = "";
          }}
        />
        <datalist id="countries">${this.countries.map((c) => html`<option value=${c.name}></option>`)}</datalist>
      </label>

      <fieldset class="field">
        <legend>Sex ${a.sex ? skip("sex") : nothing}</legend>
        <div class="choices">
          ${(["female", "male"] as const).map(
            (s) => html`<button type="button" aria-pressed=${a.sex === s} @click=${() => this.set({ sex: s })}>
              ${s === "female" ? "Girl" : "Boy"}
            </button>`,
          )}
        </div>
      </fieldset>

      <label class="field">
        <span>Variation of sex characteristics</span>
        <select
          .value=${a.variation ?? ""}
          @change=${(e: Event) => this.set({ variation: (e.target as HTMLSelectElement).value || undefined })}
        >
          <option value="" ?selected=${a.variation === undefined}>Leave out</option>
          <option value="typical" ?selected=${a.variation === "typical"}>None / typical</option>
          ${conds.map((v) => html`<option value=${v.id} ?selected=${a.variation === v.id}>${v.name}${v.karyotype ? ` (${v.karyotype})` : ""}</option>`)}
        </select>
        <small>Most people don't know; leaving it out is fine.</small>
      </label>

      <fieldset class="field">
        <legend>Twin ${a.twin !== undefined ? skip("twin") : nothing}</legend>
        <div class="choices">
          <button type="button" aria-pressed=${a.twin === false} @click=${() => this.set({ twin: false })}>Single birth</button>
          <button type="button" aria-pressed=${a.twin === true} @click=${() => this.set({ twin: true })}>Twin</button>
        </div>
      </fieldset>

      <fieldset class="field">
        <legend>Birthday ${a.month || a.day ? skip("birthday") : nothing}</legend>
        <div class="row2">
          <select @change=${(e: Event) => this.set({ month: Number((e.target as HTMLSelectElement).value) || undefined })}>
            <option value="" ?selected=${!a.month}>Month</option>
            ${MONTHS.map((m, i) => html`<option value=${i + 1} ?selected=${a.month === i + 1}>${m}</option>`)}
          </select>
          <select @change=${(e: Event) => this.set({ day: Number((e.target as HTMLSelectElement).value) || undefined })}>
            <option value="" ?selected=${!a.day}>Day</option>
            ${Array.from({ length: days }, (_, i) => html`<option value=${i + 1} ?selected=${a.day === i + 1}>${i + 1}</option>`)}
          </select>
        </div>
        ${leapNote}
      </fieldset>

      <fieldset class="field">
        <legend>Household income ${a.wealth ? skip("wealth") : nothing}</legend>
        <small>
          Per person per day, in dollars adjusted to what money buys where you live (2021 PPP). The figures are for
          ${this.data.wealth.year}, so think of your household today.
          ${country
            ? html`The typical person in ${country.name} lives on ${formatDollars(this.data.wealth.countries[country.iso3].median)} a day.`
            : html`The world's typical person lives on ${formatDollars(this.data.wealth.globalMedian)} a day.`}
        </small>
        <div class="choices wrap">
          ${this.data.wealth.classes.map(
            (c) => html`<button type="button" aria-pressed=${a.wealth === c.id} @click=${() => this.set({ wealth: c.id })}>
              <strong>${c.name}</strong><small>${formatRange(c)}</small>
            </button>`,
          )}
        </div>
      </fieldset>
    `;
  }

  /** Phones: the result is below the form, so a small bar keeps the score in view. */
  private renderMini(ev: Evaluation) {
    if (!this.filled(this.answers).some((f) => f !== "year")) return nothing;
    const tier = this.tierOf(ev.log10Odds);
    return html`<button
      type="button"
      class="mini"
      @click=${() => this.renderRoot.querySelector(".calc-result")?.scrollIntoView({ behavior: "smooth" })}
    >
      ${tier ? html`<span class="mini-tier ${tier}">${tier}</span>` : nothing}
      <span>Rarity <strong>${formatScore(ev.log10Odds)}</strong></span>
      <span class="muted">See your card ↓</span>
    </button>`;
  }

  private renderResult(ev: Evaluation) {
    const a = this.answers;
    const filled = this.filled(a);
    if (!filled.some((f) => f !== "year")) {
      return html`<div class="empty">
        <p class="big">How rare are you?</p>
        <p class="muted">Fill in as much or as little as you like. Your card builds as you go.</p>
      </div>`;
    }
    const traits = ev.results.filter((r) => r.stageId !== "sperm");
    const skippedCount = ev.skipped.length;
    const no = a.year !== undefined ? String(a.year) : "You";
    return html`
      <div class="card-slot">${this.card(ev, ev.log10Odds, skippedCount ? `${skippedCount} not included` : undefined, no)}</div>
      <p class="muted small center">
        The score includes the sperm race everyone alive won (${formatScore(Math.log10(1 / 250_000_000))}), so it compares with the game's.
      </p>
      ${this.renderPeople(ev)} ${this.renderBreakdown(traits)} ${this.renderCompare(ev)} ${this.renderShare(ev)}
    `;
  }

  private renderPeople(ev: Evaluation) {
    const y = this.answers.year;
    const births = y !== undefined && this.history ? worldBirths(this.history, y) : this.data.countries.totalBirths;
    const when = y !== undefined && this.history ? `in ${yearSlot(this.history, y).year}` : "each year";
    const n = births * 10 ** ev.log10Traits;
    const text =
      n >= 1.5
        ? html`About <strong>${roughCount(n)}</strong> babies born ${when} share this combination.`
        : n >= 0.5
          ? html`About <strong>one</strong> baby born ${when} shares this combination.`
          : html`Fewer than one a year: about one baby with this combination is born every
              <strong>${formatOneIn(Math.log10(n)).slice(5)}</strong> years.`;
    return html`<section class="people"><h3>People like you</h3><p>${text}</p></section>`;
  }

  private renderBreakdown(traits: Evaluation["results"]) {
    const parts = traits.map((r) => ({ id: r.stageId, label: r.label, points: -Math.log10(r.probability) })).filter((p) => p.points > 0.005);
    const total = parts.reduce((s, p) => s + p.points, 0);
    if (!parts.length || total <= 0) return nothing;
    parts.sort((x, y) => y.points - x.points);
    const top = parts[0];
    const headline =
      parts.length > 1 && top.points > total - top.points
        ? `Your ${FIELD_LABEL[(Object.entries(FIELD_STAGE).find(([, s]) => s === top.id)?.[0] as Field) ?? "country"].toLowerCase()} adds more than everything else combined.`
        : null;
    return html`<section class="breakdown">
      <h3>What makes you rare</h3>
      ${headline ? html`<p>${headline}</p>` : nothing}
      <ul>
        ${parts.map(
          (p) => html`<li>
            <span class="b-label">${p.label}</span>
            <span class="b-track"><span class="b-bar" style="width:${((p.points / total) * 100).toFixed(1)}%"></span></span>
            <span class="b-pts">${p.points.toFixed(1)}</span>
          </li>`,
        )}
      </ul>
      <p class="muted small">Rarity points: each trait's share of your ${total.toFixed(1)} trait points (the sperm race left out).</p>
    </section>`;
  }

  private renderCompare(ev: Evaluation) {
    if (!this.answers.country) return nothing;
    // The same answers with the country left out: the world (birth-weighted) average.
    const worldEv = this.evaluate({ ...this.answers, country: undefined });
    if ("impossible" in worldEv) return nothing;
    const world = new Map(worldEv.results.map((r) => [r.stageId, r.probability]));
    const rows = ev.results.filter((r) => r.stageId !== "sperm" && r.stageId !== "country" && world.has(r.stageId));
    if (!rows.length) return nothing;
    const name = this.countryByIso(this.answers.country)!.name;
    return html`<section class="compare">
      <h3>${name} vs the world</h3>
      <table>
        <thead><tr><th></th><th>${name}</th><th>World</th></tr></thead>
        <tbody>
          ${rows.map(
            (r) => html`<tr>
              <td>${r.stageId === "birthday" ? formatBirthday(r.value as Birthday) : r.label}</td>
              <td>${formatChance(r.probability)}</td>
              <td>${formatChance(world.get(r.stageId)!)}</td>
            </tr>`,
          )}
        </tbody>
      </table>
    </section>`;
  }

  private renderShare(ev: Evaluation) {
    const filled = this.filled(this.answers);
    const toggle = (f: Field) => {
      const next = new Set(this.hiddenFields);
      if (next.has(f)) next.delete(f);
      else next.add(f);
      this.hiddenFields = next;
    };
    return html`<section class="share">
      <h3>Share</h3>
      <p class="muted small">Untick anything you'd rather keep private. Hidden answers still count toward your score, but the link doesn't contain them.</p>
      <div class="share-fields">
        ${filled.map(
          (f) => html`<label><input type="checkbox" .checked=${!this.hiddenFields.has(f)} @change=${() => toggle(f)} /> ${FIELD_LABEL[f]}</label>`,
        )}
      </div>
      <div class="share-row">
        <button class="secondary small" @click=${() => this.copyLink(ev)}>🔗 Copy link</button>
        <span class="share-status" role="status">${this.shareStatus ?? ""}</span>
      </div>
    </section>`;
  }

  static styles = [
    cardStyles,
    frameStyles,
    frameFitStyles,
    css`
      :host {
        display: block;
      }
      .muted {
        opacity: 0.65;
      }
      .small {
        font-size: 0.8rem;
      }
      .center {
        text-align: center;
      }
      .big {
        font-size: 1.4rem;
        font-weight: 700;
        margin: 0 0 0.25rem;
      }
      .privacy {
        margin: 0 0 1rem;
        padding: 0.5rem 0.75rem;
        border-radius: 0.5rem;
        font-size: 0.85rem;
        background: color-mix(in srgb, CanvasText 6%, transparent);
      }
      .calc {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
        gap: 1.5rem;
        align-items: start;
      }
      @media (max-width: 44rem) {
        .calc {
          grid-template-columns: 1fr;
        }
      }
      .calc-form {
        display: grid;
        gap: 1rem;
      }
      .mini {
        display: none;
      }
      @media (max-width: 44rem) {
        .mini {
          position: sticky;
          bottom: 0.75rem;
          display: flex;
          align-items: center;
          gap: 0.6rem;
          font: inherit;
          font-size: 0.9rem;
          padding: 0.6rem 0.9rem;
          border-radius: 0.75rem;
          border: 1px solid color-mix(in srgb, CanvasText 20%, transparent);
          background: color-mix(in srgb, Canvas 92%, CanvasText);
          color: inherit;
          box-shadow: 0 6px 20px rgb(0 0 0 / 0.35);
          cursor: pointer;
        }
        .mini .muted {
          margin-left: auto;
          font-size: 0.8rem;
        }
      }
      .mini-tier {
        text-transform: uppercase;
        font-size: 0.7rem;
        font-weight: 700;
        letter-spacing: 0.05em;
        padding: 0.15rem 0.45rem;
        border-radius: 0.3rem;
        background: #6b7280;
        color: #fff;
      }
      .mini-tier.uncommon {
        background: #22c55e;
      }
      .mini-tier.rare {
        background: #3b82f6;
      }
      .mini-tier.epic {
        background: #a855f7;
      }
      .mini-tier.legendary {
        background: #f59e0b;
        color: #111;
      }
      .field {
        display: grid;
        gap: 0.35rem;
        margin: 0;
        padding: 0;
        border: 0;
        min-width: 0;
      }
      .field > span,
      legend {
        display: flex;
        justify-content: space-between;
        width: 100%;
        padding: 0;
        font-weight: 600;
        font-size: 0.9rem;
      }
      small {
        font-size: 0.75rem;
        opacity: 0.65;
      }
      input,
      select {
        font: inherit;
        padding: 0.45rem 0.6rem;
        border-radius: 0.45rem;
        border: 1px solid color-mix(in srgb, CanvasText 25%, transparent);
        background: Canvas;
        color: inherit;
        min-width: 0;
      }
      .row2 {
        display: grid;
        grid-template-columns: 2fr 1fr;
        gap: 0.5rem;
      }
      .choices {
        display: flex;
        gap: 0.4rem;
      }
      .choices.wrap {
        flex-wrap: wrap;
      }
      .choices button {
        font: inherit;
        font-size: 0.85rem;
        padding: 0.4rem 0.75rem;
        border-radius: 0.45rem;
        border: 1px solid color-mix(in srgb, CanvasText 25%, transparent);
        background: transparent;
        color: inherit;
        cursor: pointer;
        display: grid;
        text-align: left;
      }
      .choices button small {
        font-size: 0.7rem;
      }
      .choices button[aria-pressed="true"] {
        background: CanvasText;
        color: Canvas;
        border-color: CanvasText;
      }
      .skip {
        font: inherit;
        font-size: 0.75rem;
        font-weight: 400;
        border: 0;
        background: none;
        color: inherit;
        opacity: 0.6;
        text-decoration: underline;
        cursor: pointer;
        padding: 0;
      }
      .calc-result {
        display: grid;
        gap: 1rem;
        position: sticky;
        top: 1rem;
      }
      .empty {
        padding: 3rem 1rem;
        text-align: center;
        border: 1px dashed color-mix(in srgb, CanvasText 25%, transparent);
        border-radius: 1rem;
      }
      .card-slot {
        width: 100%;
        max-width: 22rem;
        justify-self: center;
      }
      .card-slot .life-card {
        margin: 0.5rem auto;
      }
      .warn {
        color: #f87171;
      }
      section h3 {
        margin: 0 0 0.4rem;
        font-size: 0.95rem;
      }
      section p {
        margin: 0 0 0.4rem;
        font-size: 0.9rem;
      }
      .breakdown ul {
        list-style: none;
        margin: 0;
        padding: 0;
        display: grid;
        gap: 0.3rem;
      }
      .breakdown li {
        display: grid;
        grid-template-columns: 9rem 1fr 2.2rem;
        gap: 0.5rem;
        align-items: center;
        font-size: 0.8rem;
      }
      .b-label {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .b-track {
        height: 0.6rem;
        border-radius: 0.3rem;
        background: color-mix(in srgb, CanvasText 8%, transparent);
      }
      .b-bar {
        display: block;
        height: 100%;
        border-radius: 0.3rem;
        background: #a855f7;
      }
      .b-pts {
        text-align: right;
        font-variant-numeric: tabular-nums;
      }
      table {
        width: 100%;
        border-collapse: collapse;
        font-size: 0.8rem;
      }
      th,
      td {
        text-align: right;
        padding: 0.25rem 0.4rem;
        border-bottom: 1px solid color-mix(in srgb, CanvasText 10%, transparent);
      }
      th:first-child,
      td:first-child {
        text-align: left;
      }
      .share-fields {
        display: flex;
        flex-wrap: wrap;
        gap: 0.4rem 0.9rem;
        font-size: 0.85rem;
        margin-bottom: 0.5rem;
      }
      .share-row {
        display: flex;
        align-items: center;
        gap: 0.6rem;
      }
      .secondary {
        font: inherit;
        padding: 0.3rem 0.7rem;
        font-size: 0.85rem;
        border-radius: 0.5rem;
        border: 1px solid color-mix(in srgb, CanvasText 30%, transparent);
        background: transparent;
        color: inherit;
        cursor: pointer;
      }
      .primary {
        font: inherit;
        font-weight: 600;
        padding: 0.6rem 1.2rem;
        border-radius: 0.5rem;
        border: 1px solid CanvasText;
        background: CanvasText;
        color: Canvas;
        cursor: pointer;
      }
      .share-status {
        font-size: 0.8rem;
        word-break: break-all;
      }
      .calc-shared {
        display: grid;
        justify-items: center;
        gap: 0.75rem;
        text-align: center;
      }
      .lead {
        font-size: 1.1rem;
        font-weight: 600;
        margin: 0;
      }
    `,
  ];
}

customElements.define("rarity-calculator", RarityCalculator);
