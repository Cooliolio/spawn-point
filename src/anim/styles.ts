import { css } from "lit";

/** Styles for the DOM the animators build inside the stage panel. */
export const animStyles = css`
  .big {
    font-size: 1.5rem;
    font-weight: 700;
    line-height: 1.2;
  }
  .muted {
    opacity: 0.65;
    font-size: 0.9rem;
  }
  .stage-info {
    max-width: 32rem;
    margin: 0.75rem auto 0;
    font-size: 0.9rem;
    opacity: 0.85;
    text-align: center;
  }
  .anim > div {
    width: 100%;
  }

  /* Banner */
  .banner {
    position: absolute;
    top: 0.75rem;
    left: 0.75rem;
    padding: 0.2rem 0.7rem;
    border-radius: 0.35rem;
    font-weight: 800;
    font-size: 0.85rem;
    letter-spacing: 0.08em;
    opacity: 0;
    z-index: 2;
  }
  .banner.common { display: none; }
  .banner.rare { background: #2563eb; color: white; }
  .banner.epic { background: #9333ea; color: white; }
  .banner.legendary { background: linear-gradient(90deg, #f59e0b, #fbbf24, #f59e0b); color: #1f1300; }

  /* Sperm race */
  .sperm {
    position: relative;
  }
  .sperm-canvas {
    display: block;
    width: 100%;
  }
  .sperm-caption {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 1rem;
    text-align: center;
    opacity: 0;
  }
  .sperm-intro {
    position: absolute;
    inset: 0;
    display: grid;
    place-content: center;
    text-align: center;
    gap: 0.25rem;
    background: color-mix(in srgb, Canvas 70%, transparent);
    opacity: 0;
  }
  .sperm-hud {
    position: absolute;
    left: 0.75rem;
    right: 0.75rem;
    top: 0.5rem;
    display: grid;
    gap: 0.5rem;
    opacity: 0;
    pointer-events: none;
  }
  .sperm-counter {
    font-size: 0.95rem;
    font-variant-numeric: tabular-nums;
  }
  .sperm-counter strong {
    font-size: 1.15rem;
  }
  .sperm-track {
    position: relative;
    height: 1.4rem;
    margin-right: 2.2rem;
  }
  .sperm-track-line {
    position: absolute;
    left: 0;
    right: 0;
    top: 50%;
    border-top: 2px dashed color-mix(in srgb, currentColor 35%, transparent);
  }
  .sperm-track-you {
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    padding: 0 0.4rem;
    border-radius: 0.6rem;
    background: #fbbf24;
    color: #1f1300;
    font-size: 0.7rem;
    font-weight: 800;
    text-transform: uppercase;
  }
  .sperm-track-egg {
    position: absolute;
    left: 100%;
    top: 50%;
    transform: translate(0.3rem, -50%);
    width: 1.8rem;
    height: 1.8rem;
    display: grid;
    place-items: center;
    border-radius: 50%;
    background: #fde7c8;
    border: 2px solid #fbbf24;
    color: #7c4a03;
    font-size: 0.6rem;
    font-weight: 700;
  }

  /* Country */
  .country {
    position: relative;
  }
  .map {
    display: block;
    width: 100%;
    height: auto;
    max-height: 340px;
  }
  .map .land path {
    fill: color-mix(in srgb, currentColor 14%, transparent);
    stroke: color-mix(in srgb, currentColor 30%, transparent);
    stroke-width: 0.6;
    vector-effect: non-scaling-stroke;
    transition: fill 0.08s;
  }
  .map .land path.hl {
    fill: #38bdf8;
  }
  .map .land path.target {
    fill: #fbbf24;
  }
  .map .dot {
    fill: #38bdf8;
  }
  .map .pin .head {
    fill: #ef4444;
    stroke: white;
    stroke-width: 1.5;
    vector-effect: non-scaling-stroke;
  }
  .map .pin .pulse {
    fill: none;
    stroke: #ef4444;
    stroke-width: 2;
    vector-effect: non-scaling-stroke;
  }
  .ticker {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0.5rem;
    text-align: center;
    font-size: 1.25rem;
    font-weight: 600;
  }
  .ticker .flag {
    margin-right: 0.4rem;
  }
  .place {
    position: absolute;
    left: 50%;
    bottom: 0.75rem;
    transform: translateX(-50%);
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.5rem 1rem;
    border-radius: 0.75rem;
    background: color-mix(in srgb, Canvas 85%, transparent);
    backdrop-filter: blur(4px);
    opacity: 0;
    white-space: nowrap;
  }
  .big-flag {
    font-size: 2.5rem;
    line-height: 1;
  }

  /* Sex */
  .sex,
  .typical,
  .health {
    text-align: center;
    color: color-mix(in srgb, currentColor 85%, transparent);
  }
  .health-quiet {
    font-size: 1.05rem;
    opacity: 0.75;
  }
  /* Body and family: height, hands, siblings. */
  .height,
  .hands,
  .kids {
    display: grid;
    justify-items: center;
    gap: 0.5rem;
    margin: 0 auto;
  }
  /*
   * These three are sized by width, since the SVG keeps its own ratio. The two
   * tall ones are kept narrow on purpose: at full width their captions end up
   * under the countdown pill that floats at the bottom of the stage. The
   * child selector is needed to outrank the .anim > div width: 100% rule.
   */
  .anim > .height {
    width: min(21rem, 100%);
  }
  .anim > .hands {
    width: min(20rem, 100%);
  }
  .anim > .kids {
    width: min(26rem, 100%);
  }
  .height-chart,
  .hands-chart,
  .kids-chart {
    width: 100%;
    height: auto;
    overflow: visible;
  }
  .height-floor {
    stroke: #94b4c4;
    stroke-opacity: 0.35;
    stroke-width: 2;
    stroke-linecap: round;
  }
  .height-tick {
    stroke: #94b4c4;
    stroke-opacity: 0.4;
    stroke-width: 1.2;
  }
  .height-tick-label,
  .height-avg-label {
    fill: #cfe1ea;
    font-size: 10px;
    opacity: 0.65;
    font-family: inherit;
  }
  .height-bar {
    fill: #fbbf24;
    fill-opacity: 0.75;
  }
  .height-avg line {
    stroke: #cfe1ea;
    stroke-width: 1.4;
    stroke-dasharray: 4 3;
    opacity: 0.65;
  }
  .hand-palm {
    fill: #94b4c4;
    fill-opacity: 0.25;
    stroke: #94b4c4;
    stroke-width: 2;
  }
  .hand-finger {
    stroke: #94b4c4;
    stroke-width: 5;
    stroke-linecap: round;
  }
  .hands-side.is-hit .hand-palm {
    fill: #fbbf24;
    fill-opacity: 0.35;
    stroke: #fbbf24;
  }
  .hands-side.is-hit .hand-finger {
    stroke: #fbbf24;
  }
  .kid-head,
  .kid-body {
    fill: #94b4c4;
  }
  .kid.is-you .kid-head,
  .kid.is-you .kid-body {
    fill: #fbbf24;
  }
  .height-label,
  .hands-label,
  .kids-label {
    text-align: center;
  }
  /* Hyper-realistic reveals: the mother's age, the weeks, and the risk gates. */
  .age,
  .weeks,
  .gate {
    display: grid;
    justify-items: center;
    gap: 0.5rem;
    width: min(26rem, 100%);
    margin: 0 auto;
  }
  .age-chart,
  .weeks-chart,
  .gate-chart,
  .helix-chart {
    width: 100%;
    height: auto;
    overflow: visible;
  }
  .age-band {
    fill: #94b4c4;
    fill-opacity: 0.18;
    stroke: #94b4c4;
    stroke-opacity: 0.35;
  }
  .age-band.is-hit {
    fill-opacity: 0.55;
    stroke-opacity: 0.9;
  }
  .age-marker line {
    stroke: #fbbf24;
    stroke-width: 2;
  }
  .age-marker polygon {
    fill: #fbbf24;
  }
  .age-tick {
    fill: #cfe1ea;
    font-size: 9px;
    opacity: 0.55;
    font-family: inherit;
  }
  .age-tick.is-hit {
    fill: #fbbf24;
    opacity: 1;
    font-weight: 700;
  }
  .age-label,
  .weeks-label,
  .gate-label {
    text-align: center;
  }
  .weeks-axis,
  .gate-track {
    stroke: #94b4c4;
    stroke-opacity: 0.3;
    stroke-width: 2;
    stroke-linecap: round;
  }
  .weeks-zone {
    fill: #94b4c4;
    fill-opacity: 0.08;
    stroke: #94b4c4;
    stroke-opacity: 0.25;
  }
  .weeks-zone.is-early {
    fill: #c4a88f;
    stroke: #c4a88f;
  }
  /* The side this birth fell on. */
  .weeks-zone.is-hit {
    fill-opacity: 0.5;
    stroke-opacity: 0.9;
  }
  .weeks-zone-label {
    fill: #cfe1ea;
    font-size: 8px;
    opacity: 0.75;
    font-family: inherit;
    letter-spacing: 0.04em;
  }
  .weeks-mark {
    stroke: #cfe1ea;
    stroke-width: 1.5;
    stroke-dasharray: 3 3;
    opacity: 0.6;
  }
  .weeks-tick,
  .weeks-cap,
  .gate-cap {
    fill: #cfe1ea;
    font-size: 9px;
    opacity: 0.6;
    font-family: inherit;
  }
  .gate-track.is-past {
    stroke: #8fb89c;
    stroke-opacity: 0.8;
  }
  .gate-bar {
    stroke: #8fb89c;
    stroke-width: 3;
    stroke-linecap: round;
    opacity: 0.8;
  }
  /* Green is the road taken, so a gate that shut is plain grey instead. */
  .gate-bar.is-shut {
    stroke: #94b4c4;
    opacity: 0.6;
  }
  .gate-dot {
    fill: #d8ebdf;
  }
  .gate-label .mid {
    font-size: 1rem;
    opacity: 0.8;
  }
  .gate-label.is-stop .big {
    color: #cfe1ea;
  }
  .traits-art {
    display: grid;
    justify-items: center;
  }
  .helix-strand {
    fill: none;
    stroke: #c4a88f;
    stroke-width: 2.2;
    stroke-linecap: round;
    opacity: 0.85;
  }
  .helix-rung {
    stroke: #eadbcb;
    stroke-width: 1.6;
    stroke-linecap: round;
    opacity: 0.45;
  }
  .trait-item {
    text-align: center;
  }
  .trait-name {
    font-size: 1.1rem;
    font-weight: 600;
  }
  .trait-rate {
    font-size: 0.85rem;
    opacity: 0.7;
    margin-top: 0.1rem;
  }
  .trait-lead {
    margin: 0.4rem 0 0;
    font-size: 0.85rem;
    line-height: 1.5;
    opacity: 0.8;
  }
  .card-calm {
    max-width: 30rem;
    margin: 0 auto;
    padding: 1rem 1.25rem;
    border-radius: 0.9rem;
    background: color-mix(in srgb, #64748b 14%, transparent);
    border: 1px solid color-mix(in srgb, #94a3b8 25%, transparent);
    display: grid;
    gap: 0.9rem;
  }
  .health-head {
    font-size: 0.75rem;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    opacity: 0.6;
  }
  .health-name {
    font-size: 1.15rem;
    font-weight: 600;
  }
  .health-rate {
    font-size: 0.85rem;
    opacity: 0.7;
  }
  .health-lead {
    margin: 0.3rem 0 0;
    font-size: 0.9rem;
    line-height: 1.45;
  }
  .cv {
    display: grid;
    gap: 0.5rem;
    justify-content: center;
  }
  .cv-row {
    display: flex;
    gap: 0.5rem;
  }
  .cv-swatch {
    width: 3rem;
    height: 1.5rem;
    border-radius: 0.35rem;
  }
  .variation,
  .twins,
  .birthday,
  .total-reveal {
    position: relative;
    text-align: center;
  }
  .orbit-wrap {
    position: relative;
    width: 180px;
    height: 180px;
    margin: 0 auto 0.75rem;
  }
  .orbit {
    position: absolute;
    inset: 0;
  }
  .orb {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 34px;
    height: 34px;
    margin: -17px 0 0 -17px;
    border-radius: 50%;
  }
  .orb.a { background: radial-gradient(circle at 35% 35%, #a5f3fc, #22d3ee 60%, #0e7490); box-shadow: 0 0 18px #22d3ee; }
  .orb.b { background: radial-gradient(circle at 35% 35%, #fed7aa, #fb923c 60%, #c2410c); box-shadow: 0 0 18px #fb923c; }
  .sex-symbol {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    font-size: 6rem;
    line-height: 1;
    opacity: 0;
  }
  .sex-symbol.male { color: #22d3ee; text-shadow: 0 0 24px #22d3ee88; }
  .sex-symbol.female { color: #fb923c; text-shadow: 0 0 24px #fb923c88; }

  /* Variation */
  .typical {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.75rem;
  }
  .check {
    width: 48px;
    height: 48px;
  }
  .check path {
    fill: none;
    stroke: #22c55e;
    stroke-width: 4;
    stroke-linecap: round;
    stroke-linejoin: round;
    stroke-dasharray: 1;
  }
  .strip-wrap {
    position: relative;
    width: fit-content;
    margin: 0.5rem auto 1rem;
    padding: 0.6rem 1rem;
    overflow: hidden;
    border-radius: 0.75rem;
  }
  .strip {
    display: flex;
    gap: 0.6rem;
  }
  .chromo {
    width: 2.6rem;
    height: 3.6rem;
    display: grid;
    place-items: center;
    font-size: 1.6rem;
    font-weight: 800;
    border-radius: 1.3rem;
    color: white;
    /* pinch at the centromere */
    clip-path: polygon(0 0, 100% 0, 100% 42%, 85% 50%, 100% 58%, 100% 100%, 0 100%, 0 58%, 15% 50%, 0 42%);
  }
  .chromo.x { background: linear-gradient(#a855f7, #7c3aed); }
  .chromo.y { background: linear-gradient(#22d3ee, #0891b2); }
  .zip {
    position: absolute;
    left: 0;
    right: 0;
    height: 50%;
    background: repeating-linear-gradient(90deg, #6b7280 0 6px, #9ca3af 6px 12px);
  }
  .zip.top { top: 0; }
  .zip.bottom { bottom: 0; }
  .sparkle-icon {
    font-size: 3.5rem;
    margin-bottom: 0.5rem;
  }
  .info-card {
    max-width: 30rem;
    margin: 1rem auto 0;
    padding: 0.75rem 1rem;
    border-radius: 0.75rem;
    border: 1px solid color-mix(in srgb, currentColor 20%, transparent);
    background: color-mix(in srgb, currentColor 5%, transparent);
    font-size: 0.9rem;
    text-align: left;
  }
  .info-card p {
    margin: 0 0 0.5rem;
  }
  .info-card .source {
    font-size: 0.75rem;
    opacity: 0.7;
    color: inherit;
  }

  /* Twins */
  .babies {
    position: relative;
    height: 130px;
    display: grid;
    place-items: center;
    margin-bottom: 0.75rem;
  }
  .baby {
    position: absolute;
    font-size: 4.5rem;
    width: 100px;
    height: 120px;
    display: grid;
    place-items: center;
    border-radius: 0.75rem;
    background: color-mix(in srgb, currentColor 7%, transparent);
    border: 1px solid color-mix(in srgb, currentColor 20%, transparent);
  }
  .stamp {
    position: absolute;
    font-size: 2.5rem;
    font-weight: 900;
    color: #ef4444;
    border: 4px solid #ef4444;
    border-radius: 0.5rem;
    padding: 0 0.5rem;
    background: color-mix(in srgb, Canvas 70%, transparent);
    opacity: 0;
  }

  /* Birthday */
  .calendar {
    perspective: 600px;
    margin: 0 auto 1rem;
    width: 140px;
  }
  .cal-page {
    border-radius: 0.75rem;
    overflow: hidden;
    background: Canvas;
    border: 1px solid color-mix(in srgb, currentColor 25%, transparent);
    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.25);
    transform-origin: top center;
    background-size: 300% 100%;
  }
  .cal-month {
    background: #ef4444;
    color: white;
    font-weight: 700;
    padding: 0.3rem;
    text-transform: uppercase;
    letter-spacing: 0.1em;
  }
  .cal-day {
    font-size: 4rem;
    font-weight: 800;
    line-height: 1.3;
    font-variant-numeric: tabular-nums;
  }
  .cal-page.gold {
    background-image: linear-gradient(110deg, #b45309 0%, #fbbf24 30%, #fff7d6 45%, #fbbf24 60%, #b45309 100%);
    color: #3b2300;
    border-color: #fbbf24;
    box-shadow: 0 0 30px #fbbf2488;
  }
  .cal-page.gold .cal-month {
    background: #92400e;
  }

  /* Total */
  .total-reveal .tr-summary {
    font-size: 1.1rem;
    margin: 0.5rem 0 1rem;
  }
  .total-reveal .tr-odds {
    font-size: 2rem;
    font-weight: 800;
  }
  .total-reveal .tr-score {
    font-size: 1.25rem;
    margin: 0.25rem 0 1rem;
    font-variant-numeric: tabular-nums;
  }
  .tier-badge {
    display: inline-block;
    padding: 0.35rem 1.2rem;
    border-radius: 0.5rem;
    font-size: 1.25rem;
    font-weight: 800;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    border: 2px solid currentColor;
  }

  /* Wealth ladder */
  .wealth {
    width: min(34rem, 100%);
    display: grid;
    gap: 0.6rem;
  }
  .w-title {
    font-size: 0.85rem;
    text-align: center;
  }
  .w-body {
    position: relative;
    padding-left: 2.2rem;
  }
  .w-ladder {
    list-style: none;
    margin: 0;
    padding: 0;
    border: 0;
    display: grid;
    gap: 0.3rem;
  }
  .w-rung {
    display: grid;
    grid-template-columns: 8.5rem 1fr 2.6rem;
    gap: 0.6rem;
    align-items: center;
    padding: 0.35rem 0.6rem;
    border: 1px solid color-mix(in srgb, CanvasText 12%, transparent);
    border-radius: 0.5rem;
    animation: none;
  }
  .w-rung.hit {
    border-color: currentColor;
    background: color-mix(in srgb, currentColor 12%, transparent);
  }
  .w-extreme { color: #f87171; }
  .w-low { color: #fb923c; }
  .w-middle { color: #facc15; }
  .w-upper { color: #4ade80; }
  .w-top10 { color: #60a5fa; }
  .w-top1 { color: #fbbf24; }
  .w-name {
    display: grid;
    line-height: 1.15;
  }
  .w-name strong {
    font-size: 0.85rem;
  }
  .w-name small {
    color: color-mix(in srgb, CanvasText 55%, transparent);
    font-size: 0.7rem;
    font-variant-numeric: tabular-nums;
  }
  .w-track {
    position: relative;
    height: 0.7rem;
    border-radius: 0.35rem;
    background: color-mix(in srgb, CanvasText 8%, transparent);
  }
  .w-bar {
    position: absolute;
    inset: 0 auto 0 0;
    width: var(--w);
    border-radius: 0.35rem;
    background: var(--c);
    transform-origin: left center;
  }
  .w-world {
    position: absolute;
    top: -0.2rem;
    bottom: -0.2rem;
    left: var(--w);
    width: 2px;
    background: CanvasText;
    opacity: 0.55;
  }
  .w-pct {
    text-align: right;
    font-variant-numeric: tabular-nums;
    font-size: 0.85rem;
    font-weight: 600;
  }
  .w-marker {
    position: absolute;
    left: 0;
    top: 0;
    font-size: 1.4rem;
    line-height: 1;
  }
  .w-legend {
    display: flex;
    justify-content: center;
    gap: 1rem;
    font-size: 0.7rem;
  }
  .w-legend-world::before {
    content: "";
    display: inline-block;
    width: 2px;
    height: 0.7rem;
    margin-right: 0.35rem;
    vertical-align: middle;
    background: CanvasText;
  }
  .w-label {
    text-align: center;
  }
  @media (max-width: 34rem) {
    .w-rung {
      grid-template-columns: 6.5rem 1fr 2.3rem;
    }
  }
`;

/** The life card. Cards are dark in both themes so the foil reads the same everywhere. */
export const cardStyles = css`
  .life-card,
  .anim > .life-card {
    --tier: #9ca3af;
    --tier-soft: #9ca3af33;
    width: min(300px, 100%);
    perspective: 1000px;
    margin: 1.75rem auto;
  }
  .life-card.tier-uncommon { --tier: #22c55e; --tier-soft: #22c55e33; }
  .life-card.tier-rare { --tier: #3b82f6; --tier-soft: #3b82f666; }
  .life-card.tier-epic { --tier: #a855f7; --tier-soft: #a855f788; }
  .life-card.tier-legendary { --tier: #f59e0b; --tier-soft: #f59e0b99; }

  .card-tilt {
    position: relative;
    transform-style: preserve-3d;
  }
  .card-glow {
    position: absolute;
    inset: -22px;
    border-radius: 32px;
    background: var(--tier-soft);
    filter: blur(22px);
    pointer-events: none;
  }
  .tier-common .card-glow,
  .tier-uncommon .card-glow {
    display: none;
  }
  .card-inner {
    position: relative;
    aspect-ratio: 300 / 470;
    transform-style: preserve-3d;
  }
  .card-face {
    position: absolute;
    inset: 0;
    border-radius: 16px;
    overflow: hidden;
    backface-visibility: hidden;
    -webkit-backface-visibility: hidden;
    color: #f3f4f6;
    background: #15171c;
    border: 3px solid var(--tier);
    box-shadow: 0 12px 30px rgba(0, 0, 0, 0.45);
    text-align: left;
    display: flex;
    flex-direction: column;
  }
  .card-back {
    transform: rotateY(180deg);
    display: grid;
    place-items: center;
    background: radial-gradient(circle at 50% 45%, #1f2937, #0b0c10);
    border-color: #4b5563;
  }
  .back-rings {
    position: absolute;
    inset: 0;
    background: repeating-radial-gradient(circle at 50% 45%, transparent 0 14px, rgba(251, 191, 36, 0.12) 14px 15px);
  }
  .back-logo {
    position: relative;
    text-align: center;
  }
  .back-title {
    font-size: 1.5rem;
    font-weight: 900;
    letter-spacing: 0.18em;
    color: #fbbf24;
  }
  .back-sub {
    font-size: 0.8rem;
    letter-spacing: 0.3em;
    text-transform: uppercase;
    opacity: 0.6;
  }

  .card-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 0.4rem 0.75rem;
    background: var(--tier);
    color: #0b0c10;
    font-size: 0.75rem;
    font-weight: 800;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  .card-no {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    letter-spacing: 0;
    text-transform: none;
    opacity: 0.75;
  }
  .card-art-wrap {
    position: relative;
    margin: 0.6rem 0.6rem 0;
    border-radius: 10px;
    overflow: hidden;
    background: radial-gradient(circle at 50% 50%, #263042, #10131a);
    aspect-ratio: 2 / 1;
    border: 1px solid #ffffff1a;
  }
  .card-art {
    display: block;
    width: 100%;
    height: 100%;
  }
  .art-land path {
    fill: #ffffff14;
    stroke: #ffffff22;
    stroke-width: 0.6;
    vector-effect: non-scaling-stroke;
  }
  .art-country {
    stroke: #ffffffaa;
    stroke-width: 1.2;
    vector-effect: non-scaling-stroke;
  }
  .art-stop-a { stop-color: var(--tier); }
  .art-stop-b { stop-color: color-mix(in srgb, var(--tier) 45%, #ffffff); }
  .tier-common .art-stop-a { stop-color: #6b7280; }
  .art-pin { fill: #ef4444; stroke: white; stroke-width: 1.5; vector-effect: non-scaling-stroke; }
  .art-pin-ring { fill: none; stroke: #ef4444aa; stroke-width: 1.5; vector-effect: non-scaling-stroke; }
  .card-flag {
    position: absolute;
    left: 0.45rem;
    bottom: 0.3rem;
    font-size: 1.8rem;
    line-height: 1;
    filter: drop-shadow(0 1px 2px #0008);
  }
  .card-rows li.card-skipped {
    display: block;
    text-align: center;
    font-size: 0.65rem;
    opacity: 0.5;
  }
  .card-raced {
    position: absolute;
    left: 0.5rem;
    top: 0.5rem;
    padding: 0.1rem 0.45rem;
    border-radius: 0.3rem;
    background: #7f1d1dcc;
    border: 1px solid #f87171;
    color: #fecaca;
    font-size: 0.6rem;
    font-weight: 800;
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }
  .card-x2 {
    position: absolute;
    right: 0.45rem;
    top: 0.4rem;
    padding: 0 0.35rem;
    border: 2px solid #ef4444;
    border-radius: 0.35rem;
    color: #ef4444;
    font-weight: 900;
    transform: rotate(-10deg);
    background: #15171ccc;
  }
  .card-title {
    padding: 0.5rem 0.75rem 0.25rem;
  }
  .card-name {
    font-size: 1.3rem;
    font-weight: 800;
    line-height: 1.15;
  }
  .card-sub {
    font-size: 0.8rem;
    opacity: 0.7;
  }
  .card-rows {
    list-style: none;
    margin: 0.2rem 0.6rem;
    padding: 0;
    font-size: 0.72rem;
    flex: 1;
  }
  .card-rows li {
    display: grid;
    grid-template-columns: 4.6rem 1fr auto;
    gap: 0.4rem;
    padding: 0.18rem 0.15rem;
    border-bottom: 1px solid #ffffff14;
    animation: none;
  }
  .card-rows .k { opacity: 0.55; }
  .card-rows .v { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .card-rows .p { opacity: 0.7; font-variant-numeric: tabular-nums; }
  .card-rows .hint-rare .v { color: #60a5fa; }
  .card-rows .hint-epic .v { color: #c084fc; }
  .card-rows .hint-legendary .v { color: #fbbf24; }
  .card-footer {
    display: flex;
    justify-content: space-between;
    align-items: end;
    gap: 0.5rem;
    padding: 0.5rem 0.75rem 0.65rem;
    background: linear-gradient(transparent, #00000055);
  }
  .card-odds {
    font-size: 0.95rem;
    font-weight: 800;
  }
  .card-label {
    font-size: 0.62rem;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    opacity: 0.55;
  }
  .card-score {
    text-align: right;
  }
  .card-score span {
    font-size: 1.8rem;
    font-weight: 900;
    line-height: 1;
    color: var(--tier);
    font-variant-numeric: tabular-nums;
  }

  /* Light layers, driven by --mx / --my (pointer position, 0–100). */
  .foil,
  .sparkle,
  .glare {
    position: absolute;
    inset: 0;
    pointer-events: none;
    border-radius: inherit;
  }
  .glare {
    background: radial-gradient(circle at calc(var(--mx, 50) * 1%) calc(var(--my, 30) * 1%), #ffffff40, transparent 50%);
    mix-blend-mode: soft-light;
    opacity: 0;
    transition: opacity 0.3s;
  }
  .card-tilt:hover .glare {
    opacity: 1;
  }
  .foil,
  .sparkle {
    display: none;
  }
  /* Epic: one sheen sweep on reveal. */
  .tier-epic .foil {
    display: block;
    background: linear-gradient(110deg, transparent calc(var(--sheen, -60%) - 15%), #ffffff55 var(--sheen, -60%), transparent calc(var(--sheen, -60%) + 15%));
    mix-blend-mode: overlay;
  }
  /* Legendary: holographic foil and sparkles that follow the pointer or the phone's tilt. */
  .tier-legendary .foil {
    display: block;
    background:
      linear-gradient(110deg, transparent calc(var(--sheen, -60%) - 15%), #ffffff66 var(--sheen, -60%), transparent calc(var(--sheen, -60%) + 15%)),
      repeating-linear-gradient(
        115deg,
        #ff5ea8 0%,
        #ffd25e 6%,
        #6dffb8 12%,
        #5ec8ff 18%,
        #b98bff 24%,
        #ff5ea8 30%
      );
    background-size: 100% 100%, 400% 400%;
    background-position: 0 0, calc(var(--mx, 50) * 1%) calc(var(--my, 50) * 1%);
    mix-blend-mode: color-dodge;
    opacity: 0.24;
  }
  .tier-legendary .sparkle {
    display: block;
    background-image: radial-gradient(circle, #ffffffcc 0 1px, transparent 1.6px), radial-gradient(circle, #ffffff99 0 0.8px, transparent 1.3px);
    background-size: 23px 29px, 17px 13px;
    background-position: calc(var(--mx, 50) * 0.4px) calc(var(--my, 50) * 0.3px), calc(var(--mx, 50) * -0.3px) calc(var(--my, 50) * 0.5px);
    mix-blend-mode: overlay;
    opacity: 0.5;
    -webkit-mask-image: radial-gradient(circle at calc(var(--mx, 50) * 1%) calc(var(--my, 50) * 1%), black, transparent 60%);
    mask-image: radial-gradient(circle at calc(var(--mx, 50) * 1%) calc(var(--my, 50) * 1%), black, transparent 60%);
  }
  @media (prefers-reduced-motion: reduce) {
    .glare { transition: none; }
  }
`;

/** The hand: the life card in front, companion cards fanned behind it. */
export const handStyles = css`
  /* .anim > .hand outranks the stage's ".anim > div { width: 100% }". */
  .hand,
  .anim > .hand {
    width: min(300px, 100%);
    margin: 1.75rem auto;
  }
  /* Two cards wide: the life card, and whichever companion the tabs pick. */
  .hand.has-more,
  .anim > .hand.has-more {
    width: min(640px, 100%);
  }
  .hand.has-more .hand-cards {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 1.25rem;
  }
  .hand .life-card,
  .anim > .hand .life-card {
    width: 100%;
    margin: 0;
  }
  /*
   * Every companion sits in the same grid cell, so the column is as tall as the
   * tallest of them and nothing jumps when you switch. Only one is shown.
   */
  .hand-side {
    display: grid;
  }
  .hand-side .hand-slot {
    grid-area: 1 / 1;
    opacity: 0;
    pointer-events: none;
    transform: translateY(10px);
    transition:
      opacity 0.3s ease,
      transform 0.35s cubic-bezier(0.2, 0.9, 0.3, 1.15);
  }
  .hand-side .hand-slot.is-shown {
    opacity: 1;
    pointer-events: auto;
    transform: none;
  }
  /* Side by side is two cards wide; below that they stack. */
  @media (max-width: 41rem) {
    .hand.has-more,
    .anim > .hand.has-more {
      width: min(300px, 100%);
    }
    .hand.has-more .hand-cards {
      grid-template-columns: 1fr;
      gap: 1rem;
    }
  }
  .hand-tabs {
    display: flex;
    justify-content: center;
    gap: 0.4rem;
    margin-top: 1rem;
  }
  .hand-tab {
    font: inherit;
    font-size: 0.8rem;
    padding: 0.25rem 0.85rem;
    border-radius: 999px;
    border: 1px solid #ffffff33;
    background: transparent;
    color: inherit;
    cursor: pointer;
  }
  .hand-tab[aria-pressed="true"] {
    background: #e5e7eb;
    border-color: #e5e7eb;
    color: #0b0c10;
    font-weight: 600;
  }
  @media (prefers-reduced-motion: reduce) {
    .hand-side .hand-slot { transition: none; }
  }

  /* Companion cards: calm, never tier colours, foil or glow. */
  .card-companion {
    --tier: #94b4c4;
    --tier-soft: transparent;
  }
  .card-companion .card-glow {
    display: none;
  }
  .card-companion .card-art-wrap {
    background: radial-gradient(circle at 50% 50%, #22303a, #10141a);
  }
  .comp-rings circle {
    fill: none;
    stroke: #94b4c4;
    stroke-opacity: 0.12;
  }
  .comp-pulse {
    fill: none;
    stroke: #94b4c4;
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
    opacity: 0.85;
  }
  .comp-dot {
    fill: #cfe1ea;
  }
  .comp-helix path {
    fill: none;
    stroke: #94b4c4;
    stroke-width: 2.2;
    stroke-linecap: round;
    opacity: 0.85;
  }
  .comp-rung {
    stroke: #cfe1ea;
    stroke-width: 1.6;
    stroke-linecap: round;
    opacity: 0.45;
  }
  /* The traits card leans warmer, so the two companions are told apart at a glance. */
  .companion-traits {
    --tier: #c4a88f;
  }
  .companion-traits .card-art-wrap {
    background: radial-gradient(circle at 50% 50%, #332a24, #16120f);
  }
  .companion-traits .comp-rings circle,
  .companion-traits .comp-helix path {
    stroke: #c4a88f;
  }
  .companion-traits .comp-rung {
    stroke: #eadbcb;
  }
  /* The survival card: a path through the gates, in a calmer green. */
  .comp-track {
    stroke: #8fb89c;
    stroke-width: 2;
    stroke-linecap: round;
    opacity: 0.8;
  }
  .comp-gate {
    stroke: #8fb89c;
    stroke-width: 1.4;
    stroke-linecap: round;
    opacity: 0.4;
  }
  .comp-start {
    fill: #8fb89c;
    opacity: 0.55;
  }
  .companion-survival {
    --tier: #8fb89c;
  }
  .companion-survival .card-art-wrap {
    background: radial-gradient(circle at 50% 50%, #1f2c25, #0e1411);
  }
  .companion-survival .comp-rings circle {
    stroke: #8fb89c;
  }
  .companion-survival .comp-dot {
    fill: #d8ebdf;
  }
  /* "Death in month 1" needs a little more room than the other cards' labels. */
  .companion-survival .comp-rows li {
    grid-template-columns: 7.4rem 1fr auto;
  }
  /* The body card: a figure against a measuring rule, in a cool slate. */
  .comp-rule,
  .comp-tick {
    stroke: #8fa8c4;
    stroke-linecap: round;
  }
  .comp-rule {
    stroke-width: 2;
    opacity: 0.7;
  }
  .comp-tick {
    stroke-width: 1.4;
    opacity: 0.45;
  }
  .comp-level {
    stroke: #d6e2f0;
    stroke-width: 1.2;
    stroke-dasharray: 3 3;
    opacity: 0.4;
  }
  .comp-figure {
    fill: #8fa8c4;
    fill-opacity: 0.85;
  }
  .companion-body {
    --tier: #8fa8c4;
  }
  .companion-body .card-art-wrap {
    background: radial-gradient(circle at 50% 50%, #232c39, #0f1217);
  }
  .companion-body .comp-rings circle {
    stroke: #8fa8c4;
  }
  /* Short labels here, so the value column gets the room instead. */
  .companion-body .comp-rows li {
    grid-template-columns: 6rem 1fr auto;
  }
  /* The footer lists three badges, so it needs to wrap on narrow cards. */
  .comp-footer .card-label {
    white-space: normal;
    line-height: 1.35;
  }
  .card-companion .card-name {
    font-size: 1.15rem;
  }
  .comp-rows li {
    grid-template-columns: 6.2rem 1fr auto;
  }
  .comp-rows li.comp-head {
    font-size: 0.56rem;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    opacity: 0.5;
    border-bottom-color: #ffffff26;
  }
  .comp-rows li.comp-head span:last-child {
    text-align: right;
  }
  .comp-rows .p {
    text-align: right;
  }
  .comp-rows li .v {
    font-weight: 500;
    opacity: 0.6;
  }
  .comp-rows li.marked .v {
    font-weight: 700;
    opacity: 1;
    color: #e5eef3;
  }
  .comp-rows li.marked .k {
    opacity: 0.85;
  }
  .comp-footer {
    justify-content: center;
    text-align: center;
  }
`;

/**
 * Card frames and physical feel. Each tier gets a richer frame: common plain,
 * rare a silver-blue bevel, epic purple with corner gems, legendary gold with
 * corner flourishes. Every card has a visible edge that shifts as it tilts,
 * a faint paper grain and embossed type.
 */
export const frameStyles = css`
  .life-card {
    --face: linear-gradient(#15171c, #15171c);
    --metal: linear-gradient(var(--tier), var(--tier));
    --frame-w: 3px;
  }
  .life-card.tier-uncommon {
    --metal: linear-gradient(135deg, #bbf7d0, #22c55e 35%, #14532d 60%, #4ade80);
  }
  .life-card.tier-rare {
    --frame-w: 4px;
    --metal: linear-gradient(135deg, #e0f2fe 0%, #60a5fa 20%, #1e3a8a 45%, #93c5fd 62%, #2563eb 82%, #dbeafe 100%);
  }
  .life-card.tier-epic {
    --frame-w: 5px;
    --metal: linear-gradient(135deg, #f5d0fe 0%, #c084fc 18%, #4c1d95 45%, #e9d5ff 60%, #7e22ce 82%, #f5d0fe 100%);
  }
  .life-card.tier-legendary {
    --frame-w: 6px;
    --metal: linear-gradient(135deg, #fffbeb 0%, #fbbf24 16%, #78350f 40%, #fde68a 55%, #b45309 76%, #fef3c7 100%);
  }
  .life-card.card-companion {
    --face: linear-gradient(#171b21, #12151a);
    --metal: linear-gradient(135deg, #c9dae2, #5f7a88 50%, #c9dae2);
  }

  /* The border is a gradient behind the face, so it can look like metal. */
  .life-card .card-front {
    border: var(--frame-w) solid transparent;
    background:
      var(--face) padding-box,
      var(--metal) border-box;
    /* The card's edge: a few px of thickness on the side turned away, following the tilt. */
    --ex: calc((var(--mx, 50) - 50) * -0.035px);
    --ey: calc((var(--my, 50) - 50) * -0.035px + 1px);
    --edge: color-mix(in srgb, var(--tier) 45%, #16181d);
    box-shadow:
      var(--ex) var(--ey) 0 0 var(--edge),
      calc(var(--ex) * 2) calc(var(--ey) * 2) 0 0 color-mix(in srgb, var(--edge) 75%, #000),
      calc(var(--ex) * 3) calc(var(--ey) * 3) 0 0 color-mix(in srgb, var(--edge) 55%, #000),
      0 14px 30px rgba(0, 0, 0, 0.45);
  }

  /* Metallic header strips for rare and up; legendary gets a dark gilded plate. */
  .life-card.tier-rare .card-header {
    background: linear-gradient(90deg, #1d4ed8, #60a5fa 35%, #bfdbfe 50%, #60a5fa 65%, #1d4ed8);
  }
  .life-card.tier-epic .card-header {
    background: linear-gradient(90deg, #6b21a8, #c084fc 35%, #f3e8ff 50%, #c084fc 65%, #6b21a8);
  }
  .life-card.tier-legendary .card-header {
    background: linear-gradient(#3b2506, #1c1206);
    color: #fbbf24;
    border-bottom: 1px solid #fbbf2499;
    padding-left: 1.6rem;
    padding-right: 1.6rem;
  }
  .card-sym {
    margin-right: 0.4em;
    letter-spacing: 0.05em;
  }
  .card-header {
    text-shadow: 0 1px 0 #ffffff40;
  }
  .life-card.tier-legendary .card-header {
    text-shadow: 0 1px 0 #000c;
  }

  /* Title plate with embossed type. */
  .life-card .card-title {
    margin: 0.5rem 0.6rem 0;
    padding: 0.3rem 0.6rem 0.35rem;
    border-radius: 7px;
    background: linear-gradient(#ffffff0b, #00000030);
    border: 1px solid color-mix(in srgb, var(--tier) 35%, #ffffff12);
    box-shadow: inset 0 1px 0 #ffffff14;
  }
  .life-card.tier-legendary .card-title {
    background: linear-gradient(#3b2506, #1f1405);
    border-color: #fbbf2499;
  }
  .life-card.tier-legendary .card-name {
    color: #fde68a;
  }
  .card-name {
    text-shadow: 0 1px 0 #000a, 0 -1px 0 #ffffff1f;
  }
  .card-score span {
    text-shadow: 0 1px 0 #000c, 0 -1px 0 #ffffff26;
  }

  /* Inner gilt line and corner ornaments. */
  .card-frame {
    position: absolute;
    inset: 3px;
    border-radius: 11px;
    pointer-events: none;
    z-index: 2;
  }
  .life-card.tier-rare .card-frame,
  .life-card.tier-epic .card-frame {
    border: 1px solid color-mix(in srgb, var(--tier) 40%, transparent);
  }
  .life-card.tier-legendary .card-frame {
    border: 1px solid #fde68a66;
    box-shadow: inset 0 0 0 2px transparent, inset 0 0 0 3px #fbbf2438;
  }
  .corner {
    position: absolute;
    width: 26px;
    height: 26px;
    display: none;
  }
  .corner.tl { top: -1px; left: -1px; }
  .corner.tr { top: -1px; right: -1px; transform: scaleX(-1); }
  .corner.bl { bottom: -1px; left: -1px; transform: scaleY(-1); }
  .corner.br { bottom: -1px; right: -1px; transform: scale(-1, -1); }
  .flourish {
    display: block;
    width: 100%;
    height: 100%;
    fill: none;
    stroke: #fbbf24;
    stroke-width: 1.6;
    stroke-linecap: round;
    filter: drop-shadow(0 0 2px #000a);
  }
  .flourish .thin {
    stroke-width: 1;
    opacity: 0.8;
  }
  .flourish circle {
    fill: #fde68a;
    stroke: none;
  }
  .life-card.tier-legendary .corner {
    display: block;
  }
  /* Epic: a small gem in each corner instead of a flourish. */
  .life-card.tier-epic .corner {
    display: block;
    width: 14px;
    height: 14px;
  }
  .life-card.tier-epic .corner.tl,
  .life-card.tier-epic .corner.tr { top: 2px; }
  .life-card.tier-epic .corner.bl,
  .life-card.tier-epic .corner.br { bottom: 2px; }
  .life-card.tier-epic .corner.tl,
  .life-card.tier-epic .corner.bl { left: 2px; }
  .life-card.tier-epic .corner.tr,
  .life-card.tier-epic .corner.br { right: 2px; }
  .life-card.tier-epic .corner svg {
    display: none;
  }
  .life-card.tier-epic .corner::before {
    content: "";
    position: absolute;
    inset: 2px;
    transform: rotate(45deg);
    background: radial-gradient(circle at 35% 30%, #fff 0 8%, #e9d5ff 22%, #a855f7 55%, #581c87);
    box-shadow: 0 0 6px #c084fc, 0 0 0 1px #f5d0fe;
  }

  /* Paper grain, faint enough to feel rather than see. */
  .grain {
    position: absolute;
    inset: 0;
    pointer-events: none;
    border-radius: inherit;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='140' height='140'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 0.6 0'/%3E%3C/filter%3E%3Crect width='140' height='140' filter='url(%23n)'/%3E%3C/svg%3E");
    background-size: 140px 140px;
    opacity: 0.09;
    mix-blend-mode: overlay;
  }
`;

/** Keeps the footer whole on framed cards: rows give way first, and text clears the corner ornaments. */
export const frameFitStyles = css`
  .life-card .card-rows {
    min-height: 0;
    overflow: hidden;
  }
  .life-card .card-footer {
    flex: none;
  }
  /* Win back the room the title plate and thicker frames take. */
  .life-card .card-title {
    margin-top: 0.4rem;
    padding: 0.2rem 0.55rem 0.28rem;
  }
  .life-card .card-rows li {
    padding-top: 0.14rem;
    padding-bottom: 0.14rem;
  }
  /* Eight rows or more: close the gaps rather than clip the last row. */
  .life-card .card-rows.is-dense li {
    padding-top: 0.05rem;
    padding-bottom: 0.05rem;
  }
  .life-card .card-art-wrap {
    margin-top: 0.5rem;
  }
  /* Epic gems and legendary flourishes sit in the bottom corners: keep the text inside them. */
  .life-card.tier-epic .card-footer {
    padding: 0.45rem 1.25rem 0.75rem;
  }
  .life-card.tier-legendary .card-footer {
    padding: 0.45rem 1.75rem 0.85rem;
  }
  .life-card.tier-epic .card-rows,
  .life-card.tier-legendary .card-rows {
    margin-left: 0.8rem;
    margin-right: 0.8rem;
  }
  /* Same at the top: the header's tier name and card number clear the corner ornaments. */
  .life-card.tier-epic .card-header {
    padding-left: 1.4rem;
    padding-right: 1.4rem;
  }
  .life-card.tier-legendary .card-header {
    padding: 0.5rem 2.05rem 0.45rem;
  }
`;
