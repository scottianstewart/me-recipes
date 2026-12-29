"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ingredientCount, mealCost, mealFromInput, timeText, totalMinutes } from "@/lib/library";
import { browse, costForFour, labelOf, SORTS, START, type View } from "@/lib/filters";
import { actions, useStore } from "@/lib/store";
import { Thumb } from "./Bands";
import { PeopleMark, VERDICT_LABEL } from "./People";
import AddRecipeModal from "./AddRecipeModal";
import FilterSheet from "./FilterSheet";
import NeverList from "./NeverList";
import Account from "./Account";

const KEY = "my-recipes:browse";

/** The last search and filters, so coming back from a recipe lands on the same list. */
function lastView(): View {
  try {
    return { ...START, ...JSON.parse(sessionStorage.getItem(KEY) || "{}") };
  } catch {
    return START;
  }
}

export default function RecipeList() {
  const s = useStore();
  const [view, setView] = useState<View>(lastView);
  const [filtering, setFiltering] = useState(false);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    try {
      sessionStorage.setItem(KEY, JSON.stringify(view));
    } catch {
      // Storage is blocked, so the list just starts fresh next time.
    }
  }, [view]);

  const { shown, skipped } = useMemo(() => (s ? browse(s.meals.values(), s.verdicts, view) : { shown: [], skipped: 0 }), [s, view]);

  if (!s) return <main className="page" />;

  const narrowed = !!view.typed.trim() || view.picks.length > 0;
  const showSkipped = () => setView({ ...view, picks: [...view.picks.filter((p) => !p.startsWith("who:")), "who:skip"] });

  return (
    <main className="page">
      <header className="list-head">
        <h1 className="title">Recipes</h1>
        <button className="btn" onClick={() => setAdding(true)}>Add a recipe</button>
      </header>
      <div className="find">
        <label className="find-box">
          <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="8.5" cy="8.5" r="5.5" /><path d="M12.8 12.8L17 17" /></svg>
          <input
            type="search" aria-label="Search recipes" placeholder="Name or ingredient"
            value={view.typed} onChange={(e) => setView({ ...view, typed: e.target.value })}
          />
        </label>
        <button className="btn" aria-haspopup="dialog" onClick={() => setFiltering(true)}>
          Filter{view.picks.length > 0 && <span className="num"> {view.picks.length}</span>}
        </button>
      </div>
      {view.picks.length > 0 && (
        <div className="picked" role="group" aria-label="Filters in use">
          {view.picks.map((p) => (
            <button key={p} className="pick" aria-label={`Remove ${labelOf(p)}`} onClick={() => setView({ ...view, picks: view.picks.filter((x) => x !== p) })}>
              {labelOf(p)} <span aria-hidden="true">×</span>
            </button>
          ))}
          <button className="link" onClick={() => setView({ ...view, picks: [] })}>Clear</button>
        </div>
      )}
      <p className="quiet found" role="status">
        {shown.length === 1 ? "1 recipe" : `${shown.length} recipes`}
        {view.sort && `, ${SORTS.find((x) => x.key === view.sort)?.label.toLowerCase()} first`.replace("a to z first", "A to Z")}.
        {skipped > 0 && <>{" "}{skipped} skipped {narrowed ? "also match" + (skipped === 1 ? "es" : "") : skipped === 1 ? "is hidden" : "are hidden"}. <button className="link" onClick={showSkipped}>Show skipped</button></>}
      </p>

      {shown.length === 0 ? (
        <p className="lead">
          {narrowed ? <>No recipes match. <button className="link" onClick={() => setView({ ...START, sort: view.sort })}>Clear the search and filters</button></> : "Nothing here yet."}
        </p>
      ) : (
        <ul className="recipes">
          {shown.map((m) => {
            const v = s.verdicts[m.id];
            return (
              <li key={m.id} className={v === "skip" ? "is-skipped" : ""}>
                <Link href={`/recipes/${m.id}`}>
                  <Thumb meal={m} />
                  <span>
                    <strong>{m.title}</strong>
                    <span className="dek">{m.description}</span>
                    <small>{ingredientCount(m)} ingredients, {timeText(totalMinutes(m))}{mealCost(m) > 0 && `, $${Math.round(costForFour(m))} to buy for four`}{m.source && `. ${m.source.name}${m.source.votes ? `, ${m.source.rating} stars` : ""}`}</small>
                  </span>
                  {v && <span title={VERDICT_LABEL[v]}><PeopleMark who={v} /><span className="sr">{VERDICT_LABEL[v]}</span></span>}
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <NeverList />
      <Account />

      {filtering && <FilterSheet meals={s.meals} verdicts={s.verdicts} view={view} onChange={setView} onClose={() => setFiltering(false)} />}

      {adding && (
        <AddRecipeModal onClose={() => setAdding(false)} onSave={async (r) => actions.addMeal(mealFromInput(r))} />
      )}
    </main>
  );
}
