"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { AISLES, CATALOG } from "@/lib/library/catalog";
import {
  addDays, currentWeek, DAYS_LONG, dayText, todayIs, daysGone, fromKitchen, homePeople, HOUSEHOLD, list, money, stockOn, type FromKitchen, type Slot,
} from "@/lib/planner";
import { actions, useStore, useWeekPlan, type Swapped } from "@/lib/store";
import { CloseIcon } from "./Icons";

const cap = (text: string) => text[0].toUpperCase() + text.slice(1);
const round = (n: number) => Math.round(n * 10) / 10;
const slotOf = (m: FromKitchen["meal"]): Slot => (m.tags.includes("lunch") ? "lunch" : "dinner");

/** How much there is, saved when you leave the box so half-typed numbers don't count. */
function Amount({ id, qty }: { id: string; qty: number }) {
  const { name, unit } = CATALOG[id];
  const [typed, setTyped] = useState<string | null>(null);
  const save = () => {
    const n = parseFloat(typed ?? "");
    if (typed !== null && n >= 0 && n !== round(qty)) actions.setPantry(id, n);
    setTyped(null);
  };
  return (
    <label>
      <input
        type="number" inputMode="decimal" min="0" step="any" aria-label={`How much ${name}${unit === "each" ? "" : `, in ${unit}`}`}
        value={typed ?? round(qty)} onChange={(e) => setTyped(e.target.value)} onBlur={save}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      />
      <span>{unit === "each" ? "" : unit}</span>
    </label>
  );
}

/** What's at home, and what it would make. */
export default function KitchenView() {
  const week = currentWeek();
  const s = useStore();
  const w = useWeekPlan(week);
  const [typed, setTyped] = useState("");
  const [all, setAll] = useState(false);
  const [until, setUntil] = useState("");
  const [added, setAdded] = useState<(Swapped & { id: string; text: string }) | null>(null);
  const today = daysGone(week) - 1;

  const stock = useMemo(() => (w ? stockOn(w.plan, w.groceries, w.carried, today) : {}), [w, today]);
  const people = w?.plan ? homePeople(w.plan, today) : HOUSEHOLD.adults;
  const ideas = useMemo(() => (w && s ? fromKitchen(s.meals, w.verdicts, stock, people) : []), [w, s, stock, people]);

  if (!s || !w) return <main className="page" />;
  const { plan } = w;

  const words = typed.trim().toLowerCase();
  const matches = words
    ? Object.values(CATALOG).filter((c) => c.packSize > 0 && c.stock === c.key && !(c.key in stock) && [c.name, ...c.aliases].some((n) => n.toLowerCase().includes(words))).slice(0, 6)
    : [];

  const idea = ({ meal, uses, missing, cost }: FromKitchen) => {
    const slot = slotOf(meal);
    const on = plan?.nights.findIndex((n) => n.meals.includes(meal.id)) ?? -1;
    return (
      <li key={meal.id}>
        <Link href={`/recipes/${meal.id}?for=${people}`}>{meal.title}</Link>
        <p className="quiet">
          Uses {list(uses.slice(0, 4).map((k) => CATALOG[k].name))}.
          {missing.length > 0 && ` Buy ${list(missing.map((m) => m.name))}${cost ? `, about ${money(cost)}` : ""}.`}
        </p>
        {added?.id === meal.id ? (
          <p role="status">{added.text} <button className="link" onClick={() => { actions.undoSwap(week, added.before); setAdded(null); }}>Undo</button></p>
        ) : on >= 0 ? (
          <p className="quiet">On the plan for {DAYS_LONG[on]}.</p>
        ) : plan && (
          <select
            aria-label={`Put ${meal.title} on the plan`} value=""
            onChange={(e) => {
              const day = Number(e.target.value);
              const done = actions.swapMeal(week, slot, day, [meal.id]);
              setAdded({ ...done, id: meal.id, text: `On for ${DAYS_LONG[day]} ${slot}.${done.moved.length ? " Some other meals changed to fit." : ""}` });
            }}
          >
            <option value="" disabled>Add to a {slot}</option>
            {plan.nights.map((n, day) => {
              if (day < today || (slot === "dinner" && n.have)) return null;
              const lunch = plan.lunches?.[day];
              const now = slot === "dinner" ? n.meals.map((id) => w.meals.get(id)?.title).join(" + ") : lunch?.left ? "Leftovers" : lunch ? w.meals.get(lunch.meal)?.title : "";
              return <option key={day} value={day}>{day === today ? "Today" : DAYS_LONG[day]}{now ? `, instead of ${now}` : ""}</option>;
            })}
          </select>
        )}
      </li>
    );
  };

  const ready = ideas.filter((x) => !x.missing.length);
  const nearly = ideas.filter((x) => x.missing.length);
  const shown = all ? nearly : nearly.slice(0, 6);

  return (
    <main className="page kitchen">
      <h1 className="title">Kitchen</h1>
      <p className="quiet">Meals for {people} from what you have. Oils, spices and sauces like soy are assumed.</p>

      {plan && (
        <section className="house">
          {s.house && s.house.until > todayIs() ? (
            <>
              <h2>Eating from the house until {dayText(s.house.until)}</h2>
              <p>Dinners and lunches before then use only what&apos;s here. <Link href="/">See the week</Link>, or <Link href="/groceries">the shopping list</Link> for that day.</p>
              <p>
                <button className="link" onClick={() => actions.eatFromHouse(s.house!.until)}>Pick different meals</button>
                <button className="link" onClick={() => actions.stopHouse()}>Stop</button>
              </p>
            </>
          ) : today < 6 && (
            <form onSubmit={(e) => { e.preventDefault(); if (until) actions.eatFromHouse(until); }}>
              <h2>Skip the store for a few days</h2>
              <label>Shop next on <input type="date" required min={addDays(week, today + 1)} max={addDays(week, 6)} value={until} onChange={(e) => setUntil(e.target.value)} /></label>
              <button className="btn">Plan meals from the house</button>
            </form>
          )}
        </section>
      )}

      <h2>Nothing to buy</h2>
      {ready.length ? <ul className="makes">{ready.map(idea)}</ul> : <p className="quiet">Nothing right now. Add what you have below.</p>}

      {nearly.length > 0 && (
        <>
          <h2>One or two things to buy</h2>
          <ul className="makes">{shown.map(idea)}</ul>
          {nearly.length > shown.length && <button className="link" onClick={() => setAll(true)}>Show {nearly.length - shown.length} more</button>}
        </>
      )}

      <section className="stock">
        <h2>What you have</h2>
        <p className="quiet">These come off your grocery list. Amounts go down as the week&apos;s meals pass, and up when you tick groceries. Fix any that are off.</p>
        <div className="kitchen-add">
          <input type="search" className="search" aria-label="Add food you have" placeholder="Add something you have" value={typed} onChange={(e) => setTyped(e.target.value)} />
          {words && (
            <ul>
              {matches.map((c) => (
                <li key={c.key}><button onClick={() => { actions.setPantry(c.key, c.packSize); setTyped(""); }}>{cap(c.name)}</button></li>
              ))}
              {!matches.length && <li className="quiet">Nothing new matches. It may be listed already, or no recipe here uses it.</li>}
            </ul>
          )}
        </div>
        {AISLES.map(({ key, label }) => {
          const here = Object.entries(stock).filter(([k]) => CATALOG[k].aisle === key).sort(([a], [b]) => CATALOG[a].name.localeCompare(CATALOG[b].name));
          if (!here.length) return null;
          return (
            <div key={key}>
              <h3>{label}</h3>
              <ul>
                {here.map(([k, qty]) => (
                  <li key={k}>
                    <strong>{cap(CATALOG[k].name)}</strong>
                    <Amount id={k} qty={qty} />
                    <button className="icon-btn" aria-label={`Out of ${CATALOG[k].name}`} title="We're out" onClick={() => actions.setPantry(k, 0)}><CloseIcon size={15} /></button>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </section>
    </main>
  );
}
