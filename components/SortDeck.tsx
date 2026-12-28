"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ingredientCount, timeText, totalMinutes, mealCost, type Meal } from "@/lib/library";
import { storeCost, type Verdict } from "@/lib/planner";
import { actions, useStore } from "@/lib/store";
import Ingredients from "./Ingredients";
import { Source } from "./Source";
import { PeopleMark, VERDICT_LABEL } from "./People";

const CHOICES: Verdict[] = ["adults", "everyone", "kids", "skip"];

/** Simplest first, then a steady shuffle, so the deck mixes styles but doesn't jump around between visits. */
const shuffleKey = (id: string) => {
  let h = 7;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % 9973;
};

export default function SortDeck() {
  const s = useStore();
  const [history, setHistory] = useState<string[]>([]);
  const [leaving, setLeaving] = useState<Verdict | null>(null);
  const busy = useRef(false);
  const top = useRef<HTMLDivElement>(null);

  const deck = useMemo(() => {
    if (!s) return [];
    return [...s.meals.values()]
      .filter((m) => !s.verdicts[m.id])
      .sort((a, b) => Number(!!b.custom) - Number(!!a.custom) || ingredientCount(a) - ingredientCount(b) || shuffleKey(a.id) - shuffleKey(b.id));
  }, [s]);
  const meal: Meal | undefined = deck[0];

  const choose = useCallback(
    (v: Verdict) => {
      if (!meal || busy.current) return;
      busy.current = true;
      setLeaving(v);
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      setTimeout(() => {
        actions.setVerdict(meal.id, v);
        setHistory((h) => [...h, meal.id]);
        setLeaving(null);
        busy.current = false;
        top.current?.scrollIntoView({ block: "nearest" });
      }, still ? 0 : 170);
    },
    [meal]
  );

  const undo = useCallback(() => {
    const last = history[history.length - 1];
    if (!last) return;
    actions.setVerdict(last, null);
    setHistory((h) => h.slice(0, -1));
  }, [history]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if ((e.target as HTMLElement).closest("input, textarea, select")) return;
      const n = Number(e.key);
      if (n >= 1 && n <= 4) choose(CHOICES[n - 1]);
      if (e.key === "u") undo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [choose, undo]);

  if (!s) return <main className="page" />;
  const total = s.meals.size;
  const done = total - deck.length;

  if (!meal) {
    return (
      <main className="page">
        <h1 className="title">All {total} sorted</h1>
        <p className="lead">Your weeks are planned from these. Change any of them from the recipe list.</p>
        <div className="row">
          <Link className="btn btn-main" href="/">See this week</Link>
          <button className="btn" onClick={undo} disabled={!history.length}>Undo last</button>
        </div>
      </main>
    );
  }

  return (
    <main className="page sort" ref={top}>
      <div className="sort-top">
        <p><span className="num">{done}</span> of <span className="num">{total}</span> sorted</p>
        <button className="link" onClick={undo} disabled={!history.length}>Undo</button>
      </div>
      <progress className="meter" value={done} max={total} aria-label="Recipes sorted" />

      <article className={`dish ${leaving ? `leaving-${leaving}` : ""}`} key={meal.id}>
        <div className="dish-text">
          <h1 className="title">{meal.title}</h1>
          <p className="lead">{meal.description}</p>
          <p className="facts">
            <span>{ingredientCount(meal)} ingredients</span>
            <span>{timeText(totalMinutes(meal))}</span>
            <span>${Math.round(storeCost(meal, 4))} to buy for four, uses ${Math.round(mealCost(meal, 4))} of it</span>
          </p>
          <Source meal={meal} link />
          <details className="how">
            <summary>Read the short method</summary>
            <ol>{meal.steps.map((x, i) => <li key={i}>{x}</li>)}</ol>
          </details>
        </div>
        <div>
          {meal.imageUrl && <img className="dish-photo" src={meal.imageUrl} alt="" />}
          <h2>Ingredients for four</h2>
          <Ingredients key={meal.id} meal={meal} people={4} />
        </div>
      </article>

      <div className="choices" role="group" aria-label={`Who would eat ${meal.title}?`}>
        {CHOICES.map((v) => (
          <button key={v} className={`choice ${v === "skip" ? "choice-skip" : ""}`} onClick={() => choose(v)}>
            {v !== "skip" && <PeopleMark who={v} />}
            {VERDICT_LABEL[v]}
          </button>
        ))}
      </div>
    </main>
  );
}
