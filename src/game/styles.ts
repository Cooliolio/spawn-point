import { css } from "lit";

export const raceStyles = css`
  .race {
    position: relative;
    width: 100%;
    border-radius: 0.6rem;
    overflow: hidden;
    user-select: none;
    -webkit-user-select: none;
  }
  .race-canvas {
    display: block;
    width: 100%;
    touch-action: none;
    cursor: crosshair;
  }
  .race-sprint {
    display: none;
    position: absolute;
    right: 0.5rem;
    bottom: 0.5rem;
    width: 3.6rem;
    height: 3.6rem;
    border-radius: 50%;
    border: 2px solid #fbbf24aa;
    background: #fbbf241f;
    color: #fde68a;
    font: 700 0.85rem system-ui, sans-serif;
    touch-action: none;
  }
  .race-sprint:active {
    background: #fbbf2466;
  }
  @media (pointer: coarse) {
    .race-sprint {
      display: block;
    }
  }
  .race-overlay {
    position: absolute;
    inset: 46px 0 0;
    display: grid;
    place-items: center;
    pointer-events: none;
  }
  .race-overlay > * {
    pointer-events: auto;
  }
  .race-card {
    max-width: 22rem;
    margin: 0.75rem;
    padding: 1.1rem 1.25rem;
    border-radius: 0.8rem;
    background: rgba(10, 10, 14, 0.88);
    color: #f3f4f6;
    text-align: center;
    display: grid;
    gap: 0.5rem;
    justify-items: center;
  }
  .race-card p {
    margin: 0;
    font-size: 0.9rem;
    opacity: 0.85;
  }
  .race-kicker {
    font-size: 0.7rem;
    font-weight: 700;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: #f87171;
  }
  .race-help {
    margin: 0.25rem 0;
    padding: 0;
    list-style: none;
    font-size: 0.85rem;
    display: grid;
    gap: 0.2rem;
  }
  .race-help li {
    padding: 0;
    border: 0;
    animation: none;
  }
  .race-card .primary {
    margin-top: 0.25rem;
    background: #fbbf24;
    border-color: #fbbf24;
    color: #1c1917;
  }
  .race-card .small {
    font-size: 0.75rem;
  }
  .race-end {
    padding: 0.8rem 1.4rem;
    border-radius: 0.8rem;
    background: rgba(10, 10, 14, 0.85);
    color: #fff;
    text-align: center;
    animation: race-pop 0.35s cubic-bezier(0.2, 1.6, 0.4, 1);
  }
  .race-end.won .big {
    color: #fbbf24;
  }
  .race-end.lost .big {
    color: #fca5a5;
  }
  @keyframes race-pop {
    from {
      transform: scale(0.7);
      opacity: 0;
    }
  }

  /* After a lost race */
  .lost-screen {
    padding: 1rem;
  }
  .lost-screen .kicker {
    font-size: 0.75rem;
    font-weight: 700;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: #f87171;
  }
  .lost-screen .buttons {
    display: flex;
    gap: 0.75rem;
    justify-content: center;
    flex-wrap: wrap;
  }

  .mode-toggle[aria-pressed="true"] {
    border-color: #f87171;
    background: #f8717122;
    color: #fca5a5;
    font-weight: 600;
  }
`;
