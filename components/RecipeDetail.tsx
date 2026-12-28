"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { mealCost, needsGear, timeText, whyHidden } from "@/lib/library";
import { storeCost, type Verdict } from "@/lib/planner";
import { actions, useStore } from "@/lib/store";
import Ingredients from "./Ingredients";
import { Source } from "./Source";
import { PeopleMark, VERDICT_LABEL } from "./People";
import ImageDropzone from "./ImageDropzone";

const CHOICES: Verdict[] = ["adults", "everyone", "kids", "skip"];

export default function RecipeDetail({ id }: { id: string }) {
  const s = useStore();
  const router = useRouter();
  const asked = Number(useSearchParams().get("for"));
  const [people, setPeople] = useState(asked >= 1 && asked <= 12 ? asked : 0);
  const [confirming, setConfirming] = useState(false);

  if (!s) return <main className="page" />;
  const meal = s.all.get(id);
  if (!meal) {
    return (
      <main className="page">
        <h1 className="title">That recipe isn&apos;t here</h1>
        <p className="lead">It may have been added on another device or removed.</p>
        <Link className="btn btn-main" href="/recipes">All recipes</Link>
      </main>
    );
  }

  const n = people || meal.serves;
  const verdict = s.verdicts[id];
  const hidden = whyHidden(meal, s.never, s.most);
  const log = s.cooked.filter((c) => c.id === id);

  return (
    <main className="page recipe">
      <header>
        <h1 className="title">{meal.title}</h1>
        <p className="lead">{meal.description}</p>
        <Source meal={meal} link />
        <p className="facts">
          {meal.prep > 0 && <span>{timeText(meal.prep)} prep</span>}
          {meal.cook > 0 && <span>{timeText(meal.cook)} cooking</span>}
          {mealCost(meal) > 0 && <span>${Math.round(storeCost(meal, n))} to buy, uses ${Math.round(mealCost(meal, n))} of it</span>}
          {log.length > 0 && <span>Cooked {log.length === 1 ? "once" : `${log.length} times`}</span>}
        </p>
        {hidden && (
          <p className="notice">Hidden because {hidden}.{!needsGear(meal) && <> Use &quot;Change this recipe&quot; to fix that and it comes back.</>}</p>
        )}
        <div className="row">
          <Link className="btn btn-main" href={`/recipes/${id}/cook?for=${n}`}>Start cooking</Link>
          <div className="stepper" role="group" aria-label="People">
            <button aria-label="One fewer" disabled={n <= 1} onClick={() => setPeople(n - 1)}>-</button>
            <span><span className="num">{n}</span> {n === 1 ? "person" : "people"}</span>
            <button aria-label="One more" disabled={n >= 12} onClick={() => setPeople(n + 1)}>+</button>
          </div>
        </div>
      </header>

      {meal.imageUrl && <img className="dish-photo" src={meal.imageUrl} alt={meal.title} />}

      <section className="recipe-things">
        <h2>Ingredients</h2>
        <Ingredients key={n} meal={meal} people={n} />
      </section>

      <section className="recipe-steps">
        <h2>Preparation</h2>
        {n !== meal.serves && (
          <p className="notice">As written this feeds {meal.serves}. The ingredients are scaled for {n}, so {n < meal.serves ? "use a smaller pan and check it early" : "use a bigger pan and allow extra time"}.</p>
        )}
        <ol>{meal.steps.map((x, i) => <li key={i}>{x}</li>)}</ol>
        {meal.source && <p className="quiet">These steps are a summary. <a href={meal.source.url} target="_blank" rel="noreferrer">Read the full recipe at {meal.source.name}</a>.</p>}
        {log.some((c) => c.note) && (
          <>
            <h2>Your notes</h2>
            <ul className="notes">
              {log.filter((c) => c.note).map((c) => (
                <li key={c.at}>{c.note} <small>{new Date(c.at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</small></li>
              ))}
            </ul>
          </>
        )}

        <h2>Who eats this</h2>
        <div className="choices choices-inline" role="group" aria-label="Who eats this">
          {CHOICES.map((v) => (
            <button key={v} className="choice" aria-pressed={verdict === v} onClick={() => actions.setVerdict(id, verdict === v ? null : v)}>
              {v !== "skip" && <PeopleMark who={v} />}
              {VERDICT_LABEL[v]}
            </button>
          ))}
        </div>

        {meal.sourceUrl && /^https?:/.test(meal.sourceUrl) && <p><a href={meal.sourceUrl} target="_blank" rel="noreferrer">Original recipe</a></p>}
        {meal.custom && (
          <div className="own">
            <ImageDropzone value={meal.imageUrl ?? null} onChange={(url) => actions.setPhoto(id, url)} />
            {confirming ? (
              <p className="row">
                <button className="btn" onClick={() => { actions.removeMeal(id); router.push("/recipes"); }}>Delete it for good</button>
                <button className="link" onClick={() => setConfirming(false)}>Keep it</button>
              </p>
            ) : (
              <button className="link" onClick={() => setConfirming(true)}>Delete this recipe</button>
            )}
          </div>
        )}
      </section>
    </main>
  );
}
