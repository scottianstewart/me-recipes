"use client";

import { useState } from "react";
import { CATALOG } from "@/lib/library/catalog";
import { findIngredient, shortcutsFor, type Meal, type MealLine } from "@/lib/library";
import { actions, useStore } from "@/lib/store";
import { IngredientList } from "./Bands";
import { CloseIcon } from "./Icons";

const NAMES = Object.values(CATALOG).filter((c) => c.key !== "water").map((c) => c.name).sort();

interface Row {
  id: number;
  name: string;
  amount: string;
  unit: string;
  note: string;
}

const tidy = (n: number) => (n ? String(Math.round(n * 100) / 100) : "");

/** The ingredient list, with one-tap shortcuts and an editor behind it. */
export default function Ingredients({ meal, people }: { meal: Meal; people: number }) {
  const s = useStore();
  const [editing, setEditing] = useState(false);
  const cuts = shortcutsFor(meal.id);
  const on = s?.edits[meal.id]?.shortcuts ?? [];

  if (editing) return <Editor meal={meal} people={people} onDone={() => setEditing(false)} />;

  return (
    <>
      {cuts.length > 0 && (
        <div className="shortcuts" role="group" aria-label="Shortcuts">
          <span>Use instead</span>
          {cuts.map((c) => (
            <button key={c.id} aria-pressed={on.includes(c.id)} onClick={() => actions.toggleShortcut(meal.id, c.id)}>
              {c.label}
            </button>
          ))}
        </div>
      )}
      <IngredientList meal={meal} people={people} />
      <button className="link" onClick={() => setEditing(true)}>Change this recipe</button>
    </>
  );
}

function Editor({ meal, people, onDone }: { meal: Meal; people: number; onDone: () => void }) {
  const s = useStore();
  const f = people / meal.serves;
  const saved = s?.edits[meal.id];
  const original = s?.original(meal.id) ?? meal;
  const [rows, setRows] = useState<Row[]>(() =>
    meal.lines.map((l, id) =>
      l.key
        ? { id, name: CATALOG[l.key].name, amount: tidy(l.qty * f), unit: CATALOG[l.key].unit, note: l.note }
        : { id, name: l.raw!.item, amount: Number(l.raw!.amount) ? tidy(Number(l.raw!.amount) * f) : l.raw!.amount, unit: l.raw!.unit, note: l.note }
    )
  );
  const [steps, setSteps] = useState(saved?.steps ?? original.steps);
  const [error, setError] = useState("");

  const change = (id: number, part: Partial<Row>) => setRows((all) => all.map((r) => (r.id === id ? { ...r, ...part } : r)));

  function rename(r: Row, name: string) {
    const key = findIngredient(name);
    const was = findIngredient(r.name);
    // A new ingredient drops the old prep note, and takes the unit it's sold in.
    change(r.id, { name, note: key && key !== was ? "" : r.note, unit: key ? (CATALOG[key].unit === "each" ? "" : CATALOG[key].unit) : r.unit });
  }

  function save() {
    const lines: MealLine[] = [];
    for (const r of rows) {
      const name = r.name.trim();
      if (!name) continue;
      const key = findIngredient(name);
      const n = Number(r.amount);
      if (r.amount.trim() && !(n > 0)) return setError(`Write the amount of ${name} as a number, like 0.5.`);
      if (key && CATALOG[key].packSize && !(n > 0)) return setError(`How much ${name}? It needs an amount so the grocery list is right.`);
      lines.push(
        key
          ? { key, qty: (n || 0) / f, note: r.note }
          : { key: null, qty: 0, note: r.note, raw: { amount: n ? tidy(n / f) : "", unit: r.unit, item: name, notes: r.note } }
      );
    }
    if (!lines.length) return setError("Keep at least one ingredient.");
    actions.saveEdit(meal.id, { lines, steps, shortcuts: saved?.shortcuts ?? [], prep: saved?.prep });
    onDone();
  }

  return (
    <form className="editor" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <p className="quiet">Amounts are for {people}. Type a new name to swap an ingredient.</p>
      <datalist id="ingredient-names">{NAMES.map((n) => <option key={n} value={n} />)}</datalist>
      <ul>
        {rows.map((r) => {
          const unit = r.unit === "each" ? "" : r.unit;
          return (
            <li key={r.id}>
              <input className="ed-amount num" inputMode="decimal" aria-label={`Amount of ${r.name || "new ingredient"}`} value={r.amount} onChange={(e) => change(r.id, { amount: e.target.value })} />
              <span className="ed-unit">{unit}</span>
              <input className="ed-name" list="ingredient-names" aria-label="Ingredient" placeholder="Ingredient" value={r.name} onChange={(e) => rename(r, e.target.value)} />
              <button type="button" className="btn-round" aria-label={`Remove ${r.name || "ingredient"}`} onClick={() => setRows((all) => all.filter((x) => x.id !== r.id))}>
                <CloseIcon size={14} />
              </button>
            </li>
          );
        })}
      </ul>
      <button type="button" className="link" onClick={() => setRows((all) => [...all, { id: Date.now(), name: "", amount: "", unit: "", note: "" }])}>
        Add an ingredient
      </button>
      <details className="how">
        <summary>Change the steps</summary>
        <p className="quiet">Steps don&apos;t rewrite themselves when you swap something. Clear one to remove it.</p>
        {steps.map((x, i) => (
          <textarea key={i} className="textarea" aria-label={`Step ${i + 1}`} rows={3} value={x} onChange={(e) => setSteps((all) => all.map((y, j) => (j === i ? e.target.value : y)))} />
        ))}
      </details>
      {error && <p className="error-text" role="alert">{error}</p>}
      <div className="row">
        <button className="btn btn-main">Save changes</button>
        <button type="button" className="btn" onClick={onDone}>Cancel</button>
        {saved && <button type="button" className="link" onClick={() => { actions.saveEdit(meal.id, null); onDone(); }}>Back to the original</button>}
      </div>
    </form>
  );
}
