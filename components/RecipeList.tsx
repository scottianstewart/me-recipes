"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { CATALOG } from "@/lib/library/catalog";
import { ingredientCount, mealCost, mealFromInput, timeText, totalMinutes } from "@/lib/library";
import { storeCost, type Verdict } from "@/lib/planner";
import { actions, useStore } from "@/lib/store";
import { Thumb } from "./Bands";
import { PeopleMark, VERDICT_LABEL } from "./People";
import AddRecipeModal from "./AddRecipeModal";
import NeverList from "./NeverList";
import Account from "./Account";

type Filter = "all" | "unsorted" | "italian" | "rice-cooker" | "lunch" | Verdict;
const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "italian", label: "Italian" },
  { key: "rice-cooker", label: "Rice cooker" },
  { key: "lunch", label: "Lunch" },
  { key: "everyone", label: VERDICT_LABEL.everyone },
  { key: "adults", label: VERDICT_LABEL.adults },
  { key: "kids", label: VERDICT_LABEL.kids },
  { key: "unsorted", label: "Not sorted" },
  { key: "skip", label: "Skipped" },
];

export default function RecipeList() {
  const s = useStore();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [adding, setAdding] = useState(false);

  const found = useMemo(() => {
    if (!s) return [];
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return [...s.meals.values()].filter((m) => {
      const v = s.verdicts[m.id];
      if (filter === "lunch") {
        if (!m.tags.some((t) => t === "lunch" || t === "also-lunch" || t === "kid-lunch")) return false;
      } else if (filter === "italian" || filter === "rice-cooker") {
        if (!m.tags.includes(filter)) return false;
      } else if (filter === "unsorted" ? v : filter !== "all" && v !== filter) return false;
      const text = [m.title, ...m.tags, ...m.lines.map((l) => (l.key ? CATALOG[l.key].name : l.raw!.item))].join(" ").toLowerCase();
      return words.every((x) => text.includes(x));
    });
  }, [s, q, filter]);

  if (!s) return <main className="page" />;

  return (
    <main className="page">
      <header className="list-head">
        <h1 className="title">{s.meals.size} recipes</h1>
        <button className="btn" onClick={() => setAdding(true)}>Add a recipe</button>
      </header>
      <input
        type="search" className="search" aria-label="Search recipes"
        placeholder="Search by name, style or ingredient" value={q} onChange={(e) => setQ(e.target.value)}
      />
      <div className="filters" role="group" aria-label="Show">
        {FILTERS.map((f) => (
          <button key={f.key} aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>{f.label}</button>
        ))}
      </div>

      {found.length === 0 ? (
        <p className="lead">No recipes match. Try another word, or show all of them.</p>
      ) : (
        <ul className="recipes">
          {found.map((m) => {
            const v = s.verdicts[m.id];
            return (
              <li key={m.id} className={v === "skip" ? "is-skipped" : ""}>
                <Link href={`/recipes/${m.id}`}>
                  <Thumb meal={m} />
                  <span>
                    <strong>{m.title}</strong>
                    <span className="dek">{m.description}</span>
                    <small>{ingredientCount(m)} ingredients, {timeText(totalMinutes(m))}{mealCost(m) > 0 && `, $${Math.round(storeCost(m, 4))} to buy for four`}{m.source && `. ${m.source.name}${m.source.votes ? `, ${m.source.rating} stars` : ""}`}</small>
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

      {adding && (
        <AddRecipeModal onClose={() => setAdding(false)} onSave={async (r) => actions.addMeal(mealFromInput(r))} />
      )}
    </main>
  );
}
