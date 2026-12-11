"use client";

import { useState } from "react";
import s from "./article-interactives.module.css";

type Kind = "grader" | "relativity" | "feed";

export default function ArticleInteractive({ kind }: { kind: Kind }) {
  const title = {
    grader: "Which answer gets rewarded?",
    relativity: "Two clocks, one round trip",
    feed: "One library, three different feeds",
  }[kind];
  return <section className={s.shell} aria-labelledby="article-interactive-heading">
    <p className={s.kicker}><span aria-hidden="true" /> AUR LABS · INTERACTIVE EXPLAINER</p>
    <h2 id="article-interactive-heading">{title}</h2>
    {kind === "grader" ? <Grader /> : kind === "relativity" ? <Relativity /> : <Feed />}
  </section>;
}

function Grader() {
  const [key, setKey] = useState<"reference" | "review">("reference");
  const reference = key === "reference";
  return <>
    <p className={s.intro}>Switch scoring rules. The first reflects what Model 4 expected. The second is a hypothetical human review, not an independently verified physics answer.</p>
    <fieldset className={s.choices}><legend>Scoring rule</legend>
      <label><input type="radio" name="article-grader" checked={reference} onChange={() => setKey("reference")} /> Expected answer key</label>
      <label><input type="radio" name="article-grader" checked={!reference} onChange={() => setKey("review")} /> Independent review</label>
    </fieldset>
    <div className={s.grid} aria-live="polite">
      <div className={s.card}><b className={s.number}>4</b><strong>Model’s calculated answer</strong><span>{reference ? "Would miss the expected key" : "Check the calculation"}</span></div>
      <div className={s.card}><b className={s.number}>5</b><strong>Model’s submitted answer</strong><span>{reference ? "Would match the expected key" : "Check the calculation"}</span></div>
    </div>
    <p className={s.note}>{reference ? "A key match tells you what the grader accepts. It doesn’t settle which calculation is right." : "An independent reviewer checks the assumptions and verifies the solutions before scoring either answer."}</p>
    <div className={s.sources}>
      <a href="https://alignment.anthropic.com/2026/pretraining-misalignment/#figure-25">See the Gaberil transcript (Figure 25)</a>
      <a href="https://alignment.anthropic.com/2026/pretraining-misalignment/#figure-16">See the separate training example (Figure 16)</a>
    </div>
  </>;
}

function Relativity() {
  const [speed, setSpeed] = useState(80);
  const years = 10 * Math.sqrt(1 - (speed / 100) ** 2);
  return <>
    <p className={s.intro}>Earth’s clock measures ten years. Change the spacecraft’s speed to see what its clock would measure when the two reunite.</p>
    <label className={s.sliderLabel} htmlFor="article-light-speed">Spacecraft speed <strong>{speed}% of light speed</strong></label>
    <input className={s.slider} id="article-light-speed" type="range" min={0} max={99} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} aria-valuetext={speed + " percent of light speed"} />
    <div className={s.scale} aria-hidden="true"><span>Stationary</span><span>99% of light speed</span></div>
    <div className={s.chart} aria-live="polite">
      <div><span>Earth clock</span><strong>10.00 years</strong><span className={s.track} aria-hidden="true"><span style={{ width: "100%" }} /></span></div>
      <div><span>Spacecraft clock</span><strong>{years.toFixed(2)} years</strong><span className={s.track} aria-hidden="true"><span style={{ width: years * 10 + "%" }} /></span></div>
    </div>
    <p className={s.note}>Idealized, constant-speed outward and return legs. Ignores gravity and the turnaround. Ship time = Earth time × √(1 − (speed / light speed)²).</p>
  </>;
}

const posts = [
  ["Find the folder filling your drive", "PC fixes", "Storage troubleshooting"],
  ["Diagnose a laptop that keeps freezing", "PC fixes", "Performance troubleshooting"],
  ["Build a keyboard-friendly menu", "Design", "Interface accessibility"],
  ["Pick a readable colour palette", "Design", "Interface design"],
  ["Use an array without losing track of its size", "Coding", "Data structures"],
  ["Find a bug with a small test", "Coding", "Development workflow"],
] as const;
const preferences = ["PC fixes", "Coding", "Design"] as const;
type Preference = typeof preferences[number];

function Feed() {
  const [interest, setInterest] = useState<Preference>("PC fixes");
  const ranked = [...posts].sort((a, b) => Number(b[1] === interest) - Number(a[1] === interest));
  return <>
    <p className={s.intro}>Choose one viewer interest. This toy feed moves matching posts up the list using a single signal.</p>
    <fieldset className={s.choices}><legend>Viewer interest</legend>
      {preferences.map(item => <label key={item}><input type="radio" name="article-feed" checked={interest === item} onChange={() => setInterest(item)} /> {item}</label>)}
    </fieldset>
    <p className={s.feedStatus} role="status">{interest} posts move to the top.</p>
    <ol className={s.feed}>
      {ranked.slice(0, 3).map(([title, tag, detail]) => <li key={title}><div><strong>{title}</strong><span>{detail}</span></div><b>{tag}</b></li>)}
    </ol>
    <p className={s.note}>Illustrative only. No real platform weights, account data, or prediction of reach are used.</p>
  </>;
}
