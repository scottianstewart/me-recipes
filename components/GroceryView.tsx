"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AISLES, CATALOG } from "@/lib/library/catalog";
import { amountText } from "@/lib/library";
import { addDays, buyText, currentWeek, DAYS, DAYS_LONG, dayText, money, useUps, type GroceryLine, type UseUp } from "@/lib/planner";
import { actions, extrasNow, useStore, useTrip, useWeekPlan } from "@/lib/store";
import { CloseIcon } from "./Icons";
import { ShopDay, usePlanAhead, WeekPicker } from "./WeekPicker";

const KEEPS = ["left to use up", "left for next week", "left to freeze"];

/** One line per ingredient, cut where each night takes its share. The pale end is what's left. */
function SplitBar({ line }: { line: GroceryLine }) {
  const { item, uses, left } = line;
  const total = uses.reduce((s, u) => s + u.qty, 0) + left;
  const spare = left > total * 0.06;
  const where = item.aisle === "frozen" ? "left in the freezer" : KEEPS[item.keeps];
  return (
    <div className="split">
      <div className="split-bar" aria-hidden="true">
        {uses.map((u, i) => <span key={i} style={{ flexGrow: u.qty / total }} />)}
        {spare && <span className="split-left" style={{ flexGrow: left / total }} />}
      </div>
      <ul className="uses">
        {uses.map((u, i) => (
          <li key={`${u.day}-${u.mealId}-${u.lunch}-${i}`}>
            <span>{u.day < 0 ? "All" : DAYS[u.day % 7]}</span>
            <span>
              {u.mealId ? <Link href={`/recipes/${u.mealId}?for=${u.people}`}>{u.title}</Link> : u.title}
              {u.breakfast ? " for breakfast" : u.lunch && u.mealId && " for lunch"}
            </span>
            <span className="num">{amountText(item.key, u.qty)}</span>
          </li>
        ))}
        {spare && <li><span /><span>{where[0].toUpperCase() + where.slice(1)}</span><span className="num">{amountText(item.key, left)}</span></li>}
      </ul>
    </div>
  );
}

interface Swapped { key: string; day: number; title: string; before: string[]; unsorted: string | null }

/** What else could use the rest of a package, one tap from being on the plan. */
function UseRest({ line, options, open, swapped, onToggle, onPick, onUndo }: {
  line: GroceryLine;
  options: UseUp[];
  open: boolean;
  swapped: Swapped | null;
  onToggle: () => void;
  onPick: (o: UseUp) => void;
  onUndo: () => void;
}) {
  const { key, name } = line.item;
  if (swapped?.key === key)
    return (
      <p className="use-rest" role="status">
        {DAYS_LONG[swapped.day]} is now {swapped.title}. <button className="link" onClick={onUndo}>Undo</button>
      </p>
    );
  if (!options.length) return null;
  return (
    <div className="use-rest">
      <button className="link" aria-expanded={open} onClick={onToggle}>
        {open ? "Close" : `Use more ${name}`}
      </button>
      {open && (
        <ul className="swaps">
          {options.map((o) => (
            <li key={o.meal.id}>
              <button onClick={() => onPick(o)}>
                <span>
                  <strong>{o.meal.title}</strong>
                  <small>Uses {o.uses.slice(0, 3).map((u) => `${amountText(u.key, u.qty)} ${CATALOG[u.key].name}`).join(", ")}</small>
                  <small>{DAYS_LONG[o.day]}, instead of {o.instead}{o.unsorted && ". You haven't sorted this one"}</small>
                </span>
                <span className="num">
                  {Math.abs(o.delta) < 0.005 ? "Same" : `${o.delta > 0 ? "+" : "-"}${money(Math.abs(o.delta))}`}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Nights before today are eaten, so they can't be swapped. */
function firstOpenDay(week: string): number {
  const t = new Date();
  const today = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
  return DAYS.filter((_, d) => addDays(week, d) < today).length;
}

/** Puts anything on the list, whether or not a recipe needs it. */
function AddExtra() {
  const [text, setText] = useState("");
  const add = (costco: boolean) => {
    if (!text.trim()) return;
    actions.addExtra(text.trim(), costco);
    setText("");
  };
  return (
    <form className="add-extra" onSubmit={(e) => e.preventDefault()}>
      <input type="text" className="search" maxLength={80} aria-label="Add something to the list" placeholder="Add something to the list" value={text} onChange={(e) => setText(e.target.value)} />
      {text.trim() && (
        <div className="row">
          <button type="button" className="btn" onClick={() => add(true)}>Add to Costco</button>
          <button type="button" className="btn" onClick={() => add(false)}>Add to usual stores</button>
        </div>
      )}
    </form>
  );
}

export default function GroceryView() {
  const params = useSearchParams();
  const asked = params.get("week");
  const [week, setWeek] = useState(() => (asked && /^\d{4}-\d\d-\d\d$/.test(asked) ? asked : currentWeek()));
  const s = useStore();
  const w = useWeekPlan(week);
  const trip = useTrip(week);
  usePlanAhead(week, trip);
  const [open, setOpen] = useState<string | null>(null);
  const [swapped, setSwapped] = useState<Swapped | null>(null);
  const rest = useMemo(() => {
    const out: Record<string, UseUp[]> = {};
    if (!w?.plan || !w.groceries || trip) return out;
    for (const l of [...w.groceries.lines, ...w.groceries.onHand])
      if (!l.weight && !l.item.bulk && l.left > l.item.packSize * 0.15) out[l.item.key] = useUps(w.plan, l.item.key, w, firstOpenDay(week));
    return out;
  }, [w, week, trip]);
  if (!w) return <main className="page" />;
  const { plan } = w;
  const g = trip?.groceries ?? w.groceries;

  if (!plan || !g) {
    return (
      <main className="page">
        <WeekPicker week={week} onChange={setWeek} />
        <p className="lead">There&apos;s no plan for this week, so there&apos;s nothing to buy.</p>
        <Link className="btn btn-main" href="/">Go to the week</Link>
      </main>
    );
  }

  const changeWeek = (x: string) => { setWeek(x); setOpen(null); setSwapped(null); };
  const useRest = (l: GroceryLine) => (
    <UseRest
      line={l}
      options={rest[l.item.key] ?? []}
      open={open === l.item.key}
      swapped={swapped}
      onToggle={() => setOpen(open === l.item.key ? null : l.item.key)}
      onPick={(o) => {
        const night = plan.nights[o.day];
        if (o.unsorted && night.who !== "out") actions.setVerdict(o.meal.id, night.who === "adults" ? "adults" : night.who);
        actions.setNight(week, o.day, [o.meal.id], true);
        setSwapped({ key: l.item.key, day: o.day, title: o.meal.title, before: night.meals, unsorted: o.unsorted ? o.meal.id : null });
        setOpen(null);
      }}
      onUndo={() => {
        if (!swapped) return;
        actions.setNight(week, swapped.day, swapped.before, false);
        if (swapped.unsorted) actions.setVerdict(swapped.unsorted, null);
        setSwapped(null);
      }}
    />
  );

  const got = (key: string) => plan.checked.includes(key) || !!trip?.next?.checked.includes(key);
  const tick = (key: string) => (trip ? actions.toggleTrip(week, key, !got(key)) : actions.toggleChecked(week, key));
  const items = g.lines.length + g.other.length + (s && week === currentWeek() ? extrasNow(s).length : 0);
  const extras = s && week === currentWeek() ? extrasNow(s) : [];
  const priced = (xs: typeof extras) => xs.reduce((t, x) => t + (x.price ?? 0), 0);
  const left = extras.filter((x) => !x.got).length + g.lines.filter((l) => !got(l.item.key)).length + g.other.filter((o) => !got(o.id)).length;

  return (
    <main className="page">
      <WeekPicker week={week} trip={trip} onChange={changeWeek} />
      <ShopDay week={week} trip={trip} />
      {trip && (
        <section className="trip">
          <h2>Shop on {dayText(trip.on)}</h2>
          <p>{trip.house && "You\u2019re eating from the house until then. "}This list covers {dayText(trip.on)} through {dayText(trip.last)}.</p>
        </section>
      )}
      <section className="tally">
        <p><strong className="num">{money(g.total + priced(extras))}</strong> {trip ? "for this shop" : "this week"}. {left === 0 ? "Everything's in the cart." : `${left} of ${items} things to get.`} Prices are from store listings and what you&apos;ve said you pay. Ones marked &quot;about&quot; are guesses.</p>
      </section>

      {week === currentWeek() && <AddExtra />}

      {([true, false] as const).map((bulk) => {
        const here = g.lines.filter((l) => l.item.bulk === bulk);
        const own = extras.filter((x) => x.costco === bulk);
        if (!here.length && !own.length) return null;
        return (
          <div key={String(bulk)} className="store">
            <h2>{bulk ? "Costco" : "Your usual stores"}</h2>
            <p className="quiet">
              <span className="num">{money(here.reduce((s, l) => s + l.cost, 0) + priced(own))}</span>
              {bulk ? ". Tick what you buy, and the app uses it up in later weeks before you buy more." : " at Trader Joe\u2019s, Sprouts or Whole Foods."}
            </p>
      {own.length > 0 && (
        <section className="aisle">
          <h3>You added</h3>
          <ul>
            {own.map((x) => (
              <li key={x.id} className={`own ${x.got ? "got" : ""}`}>
                <label>
                  <input type="checkbox" checked={!!x.got} onChange={() => actions.tickExtra(x.id, !x.got)} />
                  <span className="g-name"><strong>{x.text}</strong></span>
                  <span className="num">{x.price ? money(x.price) : "No price"}</span>
                </label>
                <button className="icon-btn" aria-label={`Remove ${x.text}`} title="Remove" onClick={() => actions.dropExtra(x.id)}><CloseIcon size={15} /></button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {AISLES.map(({ key, label }) => {
        const lines = here.filter((l) => l.item.aisle === key);
        if (!lines.length) return null;
        return (
          <section key={key} className="aisle">
            <h3>{label}</h3>
            <ul>
              {lines.map((l) => (
                <li key={l.item.key} className={got(l.item.key) ? "got" : ""}>
                  <label>
                    <input type="checkbox" checked={got(l.item.key)} onChange={() => tick(l.item.key)} />
                    <span className="g-name">
                      <strong>{l.item.name[0].toUpperCase() + l.item.name.slice(1)}</strong>
                      <small>{buyText(l)}</small>
                    </span>
                    <span className="num">{(l.item.guess || l.weight > 0) && "about "}{money(l.cost)}</span>
                  </label>
                  <SplitBar line={l} />
                  {!trip && l.counter > 0 && (
                    <p className="use-rest">
                      <button className="link" onClick={() => actions.toggleExact(week, l.item.key)}>
                        {l.weight ? `Buy the ${l.item.packLabel} instead` : `Buy just ${amountText(l.item.key, l.counter)}`}
                      </button>
                    </p>
                  )}
                  {useRest(l)}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
          </div>
        );
      })}

      {g.other.length > 0 && (
        <section className="aisle">
          <h2>From your own recipes</h2>
          <p className="quiet">These have no price yet, so they aren&apos;t in the total.</p>
          <ul>
            {g.other.map((o) => (
              <li key={o.id} className={got(o.id) ? "got" : ""}>
                <label>
                  <input type="checkbox" checked={got(o.id)} onChange={() => tick(o.id)} />
                  <span className="g-name"><strong>{o.text}</strong><small>{o.title}</small></span>
                </label>
              </li>
            ))}
          </ul>
        </section>
      )}

      {g.onHand.length > 0 && (
        <section className="aisle">
          <h2>Already at home</h2>
          <p className="quiet">From what you bought or counted. If something&apos;s gone, <Link href="/kitchen">fix it in Kitchen</Link>.</p>
          <ul>
            {g.onHand.map((l) => (
              <li key={l.item.key}>
                <p className="g-have"><strong>{l.item.name[0].toUpperCase() + l.item.name.slice(1)}</strong> <small>needs {amountText(l.item.key, l.need)}</small></p>
                <SplitBar line={l} />
                  {useRest(l)}
              </li>
            ))}
          </ul>
        </section>
      )}

      {g.staples.length > 0 && (
        <section className="aisle">
          <h2>Check the cupboard</h2>
          <p className="staples">{g.staples.map((x) => x.name).join(", ")}. These aren&apos;t in the total.</p>
        </section>
      )}
    </main>
  );
}
