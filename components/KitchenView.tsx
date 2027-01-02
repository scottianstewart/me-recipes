"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { AISLES, CATALOG } from "@/lib/library/catalog";
import {
  addDays, breakfastFor, currentWeek, DAYS_LONG, dayText, todayIs, daysGone, fromKitchen, homePeople, HOUSEHOLD, kidLunch, kidsNeedLunch, list, money, stockOn, type FromKitchen, type Slot, type WeekPlan,
} from "@/lib/planner";
import { actions, useStore, useTrip, useWeekPlan, type Swapped } from "@/lib/store";
import { CloseIcon } from "./Icons";

const cap = (text: string) => text[0].toUpperCase() + text.slice(1);
const round = (n: number) => Math.round(n * 10) / 10;
const slotOf = (m: FromKitchen["meal"]): Slot =>
  m.tags.includes("breakfast") ? "breakfast" : m.tags.includes("kid-lunch") ? "kids" : m.tags.includes("lunch") ? "lunch" : "dinner";
const KINDS: { slot: Slot; label: string; one: string }[] = [
  { slot: "dinner", label: "Dinner", one: "dinner" },
  { slot: "lunch", label: "Lunch", one: "lunch" },
  { slot: "breakfast", label: "Breakfast", one: "breakfast" },
  { slot: "kids", label: "Kids\u2019 lunch", one: "kids\u2019 lunch" },
];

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
  const trip = useTrip(week);
  const [all, setAll] = useState(false);
  const [kind, setKind] = useState<Slot | null>(null);
  const [until, setUntil] = useState("");
  const [added, setAdded] = useState<(Swapped & { id: string; week: string; text: string }) | null>(null);
  const today = daysGone(week) - 1;

  const stock = useMemo(() => {
    if (!w) return {};
    // A shop that covers two weeks also brought home food that only next week uses.
    const ticked = w.plan && trip ? [...new Set([...w.plan.checked, ...(trip.next?.checked ?? [])])] : [];
    if (w.plan && trip && (today >= trip.from || ticked.length)) return stockOn({ ...w.plan, checked: ticked }, trip.groceries, trip.stock, today);
    return stockOn(w.plan, w.groceries, w.carried, today);
  }, [w, trip, today]);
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
    const one = KINDS.find((k) => k.slot === slot)!.one;
    /** What's on the plan for this meal on a day. */
    const now = (p: WeekPlan, d: number): string[] => {
      const lunch = p.lunches?.[d];
      if (slot === "dinner") return p.nights[d].meals;
      if (slot === "lunch") return lunch && !lunch.left ? [lunch.meal] : [];
      return [slot === "breakfast" ? breakfastFor(p, d, w.meals, w.verdicts) : kidLunch(p, d, w.meals, w.verdicts)].flatMap((x) => x ?? []);
    };
    const days = [...(plan ? [{ p: plan, of: week, from: today }] : []), ...(trip?.next ? [{ p: trip.next, of: addDays(week, 7), from: 0 }] : [])]
      .flatMap(({ p, of, from }) => p.nights.flatMap((n, d) => (d < from ? [] : [{ p, of, d, n, name: of === week ? (d === today ? "Today" : DAYS_LONG[d]) : `Next ${DAYS_LONG[d]}` }])));
    const on = days.find(({ p, d }) => now(p, d).includes(meal.id));
    return (
      <li key={meal.id}>
        <Link href={`/recipes/${meal.id}?for=${people}`}>{meal.title}</Link>
        <p className="quiet">
          Uses {list(uses.slice(0, 4).map((k) => CATALOG[k].name))}.
          {missing.length > 0 && ` Buy ${list(missing.map((m) => m.name))}${cost ? `, about ${money(cost)}` : ""}.`}
        </p>
        {added?.id === meal.id ? (
          <p role="status">{added.text} <button className="link" onClick={() => { actions.undoSwap(added.week, added.before); setAdded(null); }}>Undo</button></p>
        ) : on ? (
          <p className="quiet">On the plan for {on.name === "Today" ? "today" : on.name === `Next ${DAYS_LONG[on.d]}` ? `next ${DAYS_LONG[on.d]}` : on.name}.</p>
        ) : plan && (
          <select
            aria-label={`Put ${meal.title} on the plan`} value=""
            onChange={(e) => {
              const { of, d, name } = days[Number(e.target.value)];
              const done = actions.swapMeal(of, slot, d, [meal.id]);
              setAdded({ ...done, id: meal.id, week: of, text: `${name}\u2019s ${one} is set.${done.moved.length ? " Some other meals changed to fit." : ""}` });
            }}
          >
            <option value="" disabled>Add to a {one}</option>
            {days.map(({ p, d, n, name }, i) => {
              if ((slot === "dinner" && (n.have || n.who === "out")) || (slot === "kids" && !kidsNeedLunch(p, d))) return null;
              const was = slot === "lunch" && p.lunches?.[d]?.left ? "leftovers" : now(p, d).map((id) => w.meals.get(id)?.title).join(" + ");
              return <option key={i} value={i}>{name}{was ? `, instead of ${was}` : ""}</option>;
            })}
          </select>
        )}
      </li>
    );
  };

  const wanted = ideas.filter((x) => !kind || slotOf(x.meal) === kind);
  const ready = wanted.filter((x) => !x.missing.length);
  const nearly = wanted.filter((x) => x.missing.length);
  const shown = all ? nearly : nearly.slice(0, 6);

  return (
    <main className="page kitchen">
      <h1 className="title">Kitchen</h1>
      <section>
        <h2>What you can make</h2>
        <p className="quiet">For {people}, from everything you have at home. Oils, spices and sauces like soy are assumed.</p>
        <div className="shortcuts" role="group" aria-label="Kind of meal">
          <button aria-pressed={!kind} onClick={() => { setKind(null); setAll(false); }}>All</button>
          {KINDS.filter((k) => ideas.some((x) => slotOf(x.meal) === k.slot)).map((k) => (
            <button key={k.slot} aria-pressed={kind === k.slot} onClick={() => { setKind(k.slot); setAll(false); }}>{k.label}</button>
          ))}
        </div>
        <h3>You have everything{ready.length > 0 && <small className="num">{ready.length}</small>}</h3>
        {ready.length ? <ul className="makes">{ready.map(idea)}</ul> : <p className="quiet">Nothing right now. Add what you have below.</p>}

        {nearly.length > 0 && (
          <>
            <h3>One or two things missing<small className="num">{nearly.length}</small></h3>
            <ul className="makes">{shown.map(idea)}</ul>
            {nearly.length > shown.length && <button className="link" onClick={() => setAll(true)}>Show {nearly.length - shown.length} more</button>}
          </>
        )}
      </section>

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
